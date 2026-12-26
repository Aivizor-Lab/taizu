"""Image making on Cloudflare Workers AI (no keeping, no training: fine for Safe mode too).

Tries FLUX.2 Klein first (better pictures), then FLUX.1 Schnell (documented JSON format).
"""
import base64
import os

import httpx

_client = httpx.AsyncClient(timeout=httpx.Timeout(connect=8, read=90, write=20, pool=8))
last_problem: dict[str, str | None] = {"image": None}

SIZES = {"square": (1024, 1024), "portrait": (768, 1024), "landscape": (1024, 768)}


def _url(model: str) -> str:
    return f"https://api.cloudflare.com/client/v4/accounts/{os.getenv('CLOUDFLARE_ACCOUNT_ID', '')}/ai/run/{model}"


def available() -> bool:
    return bool(os.getenv("CLOUDFLARE_API_TOKEN") and os.getenv("CLOUDFLARE_ACCOUNT_ID"))


def _pick_image(r: httpx.Response) -> str | None:
    if r.headers.get("content-type", "").startswith("image/"):
        return "data:" + r.headers["content-type"].split(";")[0] + ";base64," + base64.b64encode(r.content).decode()
    try:
        j = r.json()
    except ValueError:
        return None
    img = (j.get("result") or {}).get("image") if isinstance(j.get("result"), dict) else j.get("image")
    if not img:
        return None
    return img if img.startswith("data:") else "data:image/jpeg;base64," + img


def _file(data_url: str) -> tuple[str, bytes, str]:
    head, data = data_url.split(",", 1)
    kind = head[5:].split(";")[0]
    return "picture." + kind.split("/")[-1], base64.b64decode(data), kind


async def make(prompt: str, size: str = "square", pictures: list[str] | None = None) -> tuple[str, str] | None:
    """Returns (data URL, model label) or None. With pictures (each under 512x512, at most 4), changes them instead."""
    w, h = SIZES.get(size, SIZES["square"])
    headers = {"Authorization": f"Bearer {os.getenv('CLOUDFLARE_API_TOKEN', '')}"}
    tries = [
        ("FLUX.2 Klein", "@cf/black-forest-labs/flux-2-klein-4b",
         {"files": {"prompt": (None, prompt), "width": (None, str(w)), "height": (None, str(h))}}),
        ("FLUX.1 Schnell", "@cf/black-forest-labs/flux-1-schnell", {"json": {"prompt": prompt, "steps": 6}}),
    ]
    if pictures:  # only FLUX.2 can start from a picture
        tries = tries[:1]
        tries[0][2]["files"].update({f"input_image_{i}": _file(p) for i, p in enumerate(pictures[:4])})
    for label, model, kw in tries:
        try:
            r = await _client.post(_url(model), headers=headers, **kw)
        except httpx.HTTPError as e:
            last_problem["image"] = f"{label}: {type(e).__name__}"
            continue
        if r.status_code != 200:
            last_problem["image"] = f"{label}: HTTP {r.status_code}"
            continue
        img = _pick_image(r)
        if img:
            last_problem["image"] = None
            return img, label
        last_problem["image"] = f"{label}: no image in answer"
    return None
