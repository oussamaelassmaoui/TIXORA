import { defineCloudflareConfig } from '@opennextjs/cloudflare';

// Business data and PDF generation stay in Laravel. No persistent Worker cache required.
export default defineCloudflareConfig({});
