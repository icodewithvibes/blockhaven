# Rick & Morty Claude proxy

A tiny Cloudflare Worker that lets everyone who plays Blockhaven get the smart, Claude-run Rick and Morty without
pasting a key. The Claude API key is stored as a Cloudflare **secret**: it is never in the game's code or on GitHub.

It only forwards the game's own Rick & Morty requests (from the game's web pages, allowed models, capped size)
and limits each player to 20 calls a minute. Every call is billed to the key's Claude Console account.

## Set it up (once)

1. Make a free Cloudflare account at dash.cloudflare.com.
2. In this folder, sign in to Cloudflare (opens your browser):
   `npx wrangler login`
3. Add your Claude API key as a secret (paste it when asked; it isn't shown or saved anywhere else):
   `npx wrangler secret put ANTHROPIC_API_KEY`
4. Publish the worker:
   `npx wrangler deploy`
   It prints an address like `https://blockhaven-rm.<you>.workers.dev`.
5. Put that address in `PROXY_URL` at the top of `js/agents.js` and push.

## Keep the bill safe

In the Claude Console, set a monthly **spend limit** (Settings → Limits). That is the hard cap on what the
proxy can ever cost. In the game, Haiku is the cheapest model.

To change the key later, run step 3 again. To shut it off, run `npx wrangler delete`.
