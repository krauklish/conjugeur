// Deployment configuration.

// Base URL of the sync backend (the Cloudflare Worker in sync/), without a
// trailing slash, e.g. 'https://conjugeur-sync.example.workers.dev'.
// Empty: the sync feature is hidden and nothing is ever sent anywhere.
export const SYNC_URL = 'https://conjugeur-sync.krauklish.workers.dev';
