// Backup address for the Rick & Morty Claude proxy: some school networks block *.workers.dev.
// This Pages Function just hands every request to the real Worker (blockhaven-rm) through a
// service binding, so the Claude key, the checks and the rate limit all stay in one place.
export async function onRequest({ request, env }) {
  return env.RM.fetch(request);
}
