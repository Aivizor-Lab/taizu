// Tells the app which country a request comes from (Vercel adds this header).
// The backend uses it only to skip models that may not serve some regions.
export async function GET(request: Request) {
  const country = (request.headers.get("x-vercel-ip-country") ?? "").toUpperCase().slice(0, 2);
  return Response.json({ country }, { headers: { "Cache-Control": "private, max-age=3600" } });
}
