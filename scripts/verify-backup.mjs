// Verifies every compressed archive, JSON document, count, and (for new backups) checksum.
// Usage: npm run backup:verify -- backups/<timestamp>
import { existsSync } from 'node:fs';
import path from 'node:path';
import { verifyBackup } from './lib/backup-verification.mjs';

const source = process.argv[2];
if (!source || !existsSync(path.join(source, 'manifest.json'))) {
  console.error(
    'Give a Minutes backup folder, e.g. npm run backup:verify -- backups/<timestamp>'
  );
  process.exit(1);
}
try {
  const manifest = await verifyBackup(
    source,
    ({ name, count, checksumPresent }) => {
      console.log(
        `${name}: ${count} documents, ${checksumPresent ? 'checksum verified' : 'legacy backup (no checksum)'}`
      );
    }
  );
  console.log(
    `Backup verified: ${manifest.database} from ${manifest.createdAt}`
  );
} catch (error) {
  console.error(`Backup verification failed: ${error.message}`);
  process.exitCode = 1;
}
