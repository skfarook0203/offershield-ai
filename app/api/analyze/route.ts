interface AnalyzeRequestBody {
  text?: unknown;
  channel?: unknown;
}

interface AdaptionOutputContent {
  text?: string;
}

interface AdaptionOutputItem {
  type?: string;
  content?: AdaptionOutputContent[];
}

interface AdaptionResponseData {
  output_text?: string;
  output?: AdaptionOutputItem[];
  error?: {
    message?: string;
  };
}

const INVESTIGATOR_INSTRUCTIONS =
  'You are an Indian Student & Job Scam Investigator. Analyze the internship/job message for fake registration fees, UPI deposit traps, Telegram prepaid task scams, and spoofed company domains. Calibrate riskScore accurately: obvious scams with upfront fees, UPI deposits, or Telegram prepaid tasks should score 80-100; clearly legitimate interview invites from official company domains with zero fees and standard hiring steps should score 0-20 without inventing hypothetical future risks. Always provide a non-empty ready-to-send verificationEmail (a short email template to the real company\'s official HR/careers address to verify the offer). Respond ONLY with valid JSON (no markdown fences) matching this exact schema: { "riskScore": number, "verdict": string, "summary": string, "redFlags": [{ "title": string, "severity": "high" | "medium", "detail": string }], "greenFlags": string[], "nextSteps": string[], "verificationEmail": string }.';

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fencedMatch ? fencedMatch[1].trim() : trimmed;
}

function extractResponseText(data: AdaptionResponseData): string | undefined {
  if (typeof data.output_text === "string" && data.output_text.trim().length > 0) {
    return data.output_text;
  }

  return (
    data.output?.find((o) => o.type === "message")?.content?.[0]?.text ??
    data.output?.[0]?.content?.[0]?.text
  );
}

export async function POST(request: Request) {
  let body: AnalyzeRequestBody;
  try {
    body = (await request.json()) as AnalyzeRequestBody;
  } catch {
    return Response.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const text = typeof body.text === "string" ? body.text.trim() : "";
  const channel =
    typeof body.channel === "string" && body.channel.trim().length > 0
      ? body.channel.trim()
      : "Unknown";

  if (!text) {
    return Response.json(
      { error: "Message text is required." },
      { status: 400 }
    );
  }

  const baseUrl = process.env.ADAPTION_BASE_URL?.replace(/\/+$/, "");
  const apiKey = process.env.ADAPTION_API_KEY;
  const model = process.env.ADAPTION_MODEL;

  if (!baseUrl || !apiKey || !model) {
    return Response.json(
      {
        error:
          "Server configuration error: ADAPTION_BASE_URL, ADAPTION_API_KEY, and ADAPTION_MODEL must be set.",
      },
      { status: 500 }
    );
  }

  const start = Date.now();

  try {
    const upstreamResponse = await fetch(`${baseUrl}/responses`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        instructions: INVESTIGATOR_INSTRUCTIONS,
        input: "Channel: " + channel + "\n\nMessage:\n" + text,
      }),
    });

    const rawBody = await upstreamResponse.text();

    if (!upstreamResponse.ok) {
      let upstreamMessage = `Adaption API returned status ${upstreamResponse.status}`;
      try {
        const parsedErr = JSON.parse(rawBody) as AdaptionResponseData;
        if (parsedErr.error?.message) {
          upstreamMessage = parsedErr.error.message;
        }
      } catch {
        if (rawBody.trim()) {
          upstreamMessage = `${upstreamMessage}: ${rawBody.slice(0, 300)}`;
        }
      }

      return Response.json(
        { error: upstreamMessage },
        { status: upstreamResponse.status >= 400 && upstreamResponse.status < 600 ? upstreamResponse.status : 502 }
      );
    }

    let data: AdaptionResponseData;
    try {
      data = JSON.parse(rawBody) as AdaptionResponseData;
    } catch {
      return Response.json(
        { error: "Adaption API returned a non-JSON response." },
        { status: 502 }
      );
    }

    const outputText = extractResponseText(data);
    if (!outputText || !outputText.trim()) {
      return Response.json(
        { error: "Adaption API returned an empty response." },
        { status: 502 }
      );
    }

    const cleaned = stripMarkdownFences(outputText);

    let result: Record<string, unknown>;
    try {
      result = JSON.parse(cleaned) as Record<string, unknown>;
    } catch {
      return Response.json(
        {
          error: "Model output was not valid JSON.",
          rawOutput: outputText,
        },
        { status: 502 }
      );
    }

    if (
      typeof result.verificationEmail !== "string" ||
      !result.verificationEmail.trim()
    ) {
      result.verificationEmail =
        "Subject: Verification of Job/Internship Offer\n\nDear HR Team,\n\nI received an offer/outreach message claiming to be from your organization. Before proceeding, could you please confirm via your official domain whether this opportunity and sender are legitimate?\n\nThank you,\n[Your Name]";
    }

    return Response.json({
      result,
      latencyMs: Date.now() - start,
      model,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to reach Adaption API.";
    return Response.json({ error: message }, { status: 502 });
  }
}
