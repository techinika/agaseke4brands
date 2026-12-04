/**
 * Pure Web Crypto AWS Signature Version 4 implementation for Amazon SES v2 API
 * inside Cloudflare Workers (zero Node.js dependencies).
 */

const encoder = new TextEncoder();

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256Hex(data: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", encoder.encode(data));
  return toHex(hash);
}

async function hmacSha256(key: ArrayBuffer | Uint8Array, message: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(message));
}

async function getSigningKey(
  secretAccessKey: string,
  dateStamp: string,
  region: string,
  service: string
): Promise<ArrayBuffer> {
  const kDate = await hmacSha256(encoder.encode(`AWS4${secretAccessKey}`), dateStamp);
  const kRegion = await hmacSha256(kDate, region);
  const kService = await hmacSha256(kRegion, service);
  return hmacSha256(kService, "aws4_request");
}

export interface SesSendParams {
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  fromEmail: string;
  replyToEmail?: string;
  toEmail: string;
  subject: string;
  textBody: string;
  htmlBody?: string;
}

export async function sendViaAmazonSes(params: SesSendParams): Promise<{ messageId: string }> {
  const host = `email.${params.region}.amazonaws.com`;
  const path = "/v2/email/outbound-emails";
  const endpoint = `https://${host}${path}`;

  const payload = JSON.stringify({
    FromEmailAddress: params.fromEmail,
    ...(params.replyToEmail ? { ReplyToAddresses: [params.replyToEmail] } : {}),
    Destination: {
      ToAddresses: [params.toEmail],
    },
    Content: {
      Simple: {
        Subject: { Data: params.subject, Charset: "UTF-8" },
        Body: {
          Text: { Data: params.textBody, Charset: "UTF-8" },
          ...(params.htmlBody
            ? { Html: { Data: params.htmlBody, Charset: "UTF-8" } }
            : {}),
        },
      },
    },
  });

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = await sha256Hex(payload);

  const canonicalHeaders =
    `content-type:application/json\n` +
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";

  const canonicalRequest = [
    "POST",
    path,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${params.region}/ses/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = await getSigningKey(
    params.secretAccessKey,
    dateStamp,
    params.region,
    "ses"
  );
  const signature = toHex(await hmacSha256(signingKey, stringToSign));

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${params.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Amz-Date": amzDate,
      "X-Amz-Content-Sha256": payloadHash,
      Authorization: authorization,
    },
    body: payload,
  });

  const bodyText = await response.text();
  if (!response.ok) {
    throw new Error(`Amazon SES error (${response.status}): ${bodyText}`);
  }
  const parsed = JSON.parse(bodyText) as { MessageId?: string };
  return { messageId: parsed.MessageId || `ses_${Date.now()}` };
}
