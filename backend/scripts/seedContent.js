require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const ContentPage = require('../src/models/ContentPage');
const DEFAULTS = require('../src/data/contentDefaults');

/**
 * Seeds the editable content pages (privacy policies). Pages that already exist are left alone — the admin may have
 * edited them. `--force` overwrites them with the seed text.
 *   npm run seed:content            npm run seed:content -- --force
 */
(async () => {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set in backend/.env');
  const force = process.argv.includes('--force');
  await mongoose.connect(process.env.MONGODB_URI);
  for (const [key, page] of Object.entries(DEFAULTS)) {
    const exists = await ContentPage.exists({ key });
    if (exists && !force) { console.log(`= ${key} (already there, kept)`); continue; }
    await ContentPage.findOneAndUpdate({ key }, page, { upsert: true });
    console.log(`${exists ? '↻' : '+'} ${key}`);
  }
  await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
