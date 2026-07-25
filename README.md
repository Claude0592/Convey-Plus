# ConveyPlus Social Agent

An automated social-media studio for ConveyPlus. It creates an on-brand flyer and
caption with OpenAI, then publishes to a connected Facebook Page and TikTok account
on a daily schedule.

## Run locally

```bash
cp .env.example .env
npm start
```

Open <http://localhost:3000>. The dashboard works in demo mode without credentials;
generation and publishing become live when the relevant environment variables are
set.

## Configuration

| Variable | Purpose |
| --- | --- |
| `OPENAI_API_KEY` | Generates the caption and flyer image |
| `OPENAI_TEXT_MODEL` | Caption model (default `gpt-4.1-mini`) |
| `OPENAI_IMAGE_MODEL` | Image model (default `gpt-image-1`) |
| `FACEBOOK_PAGE_ID` | Destination Facebook Page |
| `FACEBOOK_PAGE_TOKEN` | Long-lived Page access token |
| `TIKTOK_ACCESS_TOKEN` | TikTok Content Posting API token |
| `PUBLIC_BASE_URL` | Public HTTPS origin used by social networks to fetch flyers |
| `PORT` | HTTP port (default `3000`) |

Facebook publishing uses the Page Photos endpoint. TikTok photo publishing requires
an approved Content Posting API app and a verified public URL prefix. Keep `.env`
private; the dashboard never sends secrets to the browser.

## Commands

```bash
npm start       # run the server and scheduler
npm test        # run unit tests
```
