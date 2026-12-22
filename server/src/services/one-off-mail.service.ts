import { env } from '@/config/env';
import { db } from '@/database/db';
import { recordAudit } from '@/services/audit.service';
import { sendMail, type MailMessage } from '@/services/email.service';
import { logger } from '@/utils/logger';

/**
 * One-off emails to every photographer, started from the database instead of
 * from a deploy or a signed-in Console session.
 *
 * ── How a send is started ───────────────────────────────────────────────────
 *
 * An operator inserts an `audit_logs` row with the action
 * `<campaign>.requested`. Within a few minutes the server notices it and sends
 * the campaign once. Each request is answered by exactly one `.completed` or
 * `.halted` row, so a campaign runs again only if someone asks again.
 *
 * ── How a duplicate is prevented ────────────────────────────────────────────
 *
 * Every delivered message leaves a `<campaign>.sent` row against that
 * photographer, and anyone who already has one is skipped. A second request, a
 * restart halfway through or a re-run after a halt therefore only reaches the
 * people who have not had it yet. One run at a time per process.
 *
 * ── Why it stops on failures ────────────────────────────────────────────────
 *
 * Two refusals in a row mean the provider is refusing everything (a bad key,
 * an unverified domain, a spent quota), not that one address is wrong. The run
 * halts, says why, and the rest wait for the next request rather than
 * collecting a failure each.
 */

interface Campaign {
  key: string;
  message: (to: string, name: string) => MailMessage;
}

const siteUrl = (path: string) => `${env.CLIENT_URL.replace(/\/+$/, '')}${path}`;

const CAMPAIGNS: Campaign[] = [
  {
    key: 'photographers.mobile_number_email',
    message: (to, name) => ({
      to,
      subject: 'A small request from ARTINU',
      heading: 'A small request from ARTINU',
      body:
        `Hi ${name},\n\n` +
        'Thank you for being part of ARTINU. It means a lot to have your photographs on our walls.\n\n' +
        'One small favour: please add your mobile number to your ARTINU account. It helps us reach ' +
        'you quickly when a café picks your photograph, when your print is being framed, or if we ' +
        'need to check something with you.\n\n' +
        'It takes less than a minute. Sign in at artinu.in, and if your number is missing, the site ' +
        "will ask for it straight away. If we already have it, there's nothing more you need to do.\n\n" +
        'If you have any questions, just reply to this email.\n\n' +
        'Warm regards,\nTeam ARTINU',
      cta: { label: 'Sign in to ARTINU', url: siteUrl('/signin') },
      priority: 'normal',
    }),
  },
];

/** Leave this long between messages; the provider allows a couple a second. */
const SPACING_MS = 1200;
const HALT_AFTER_FAILURES = 2;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const isUpper = (value: string) => /\p{L}/u.test(value) && value === value.toUpperCase();
const capitalise = (word: string) =>
  word === word.toLowerCase() || word === word.toUpperCase()
    ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    : word;

/**
 * The name a greeting should use, from what people typed at registration.
 *
 * Leading initials ("C Surya sai", "S R Kiran") are passed over, as is a short
 * all-capital tag in front of a name ("TMZ Rehan"). A name typed entirely in
 * capitals or lower case is put in ordinary case. A word with a capital in the
 * middle ("TruSens") is a brand rather than a name, so the other name on the
 * profile is tried. With nothing usable, the greeting is "Hi there".
 */
export function greetingName(...candidates: (string | null | undefined)[]): string {
  for (const candidate of candidates) {
    const text = candidate?.trim();
    if (!text) continue;

    const shouting = isUpper(text);
    let brand = false;

    for (const raw of text.split(/\s+/)) {
      const word = raw.includes('.') ? raw.split('.').find((part) => part.length >= 2) ?? '' : raw;
      if (word.length < 2 || !/^\p{L}/u.test(word)) continue;
      if (!shouting && isUpper(word) && word.length <= 3) continue;
      if (!shouting && /\p{Ll}\p{Lu}/u.test(word)) {
        brand = true;
        break;
      }
      return capitalise(word);
    }

    if (brand) continue;
  }
  return 'there';
}

async function sendCampaign(campaign: Campaign) {
  const summary = { recipients: 0, sent: 0, alreadySent: 0, failed: 0, halted: false, reason: '' };

  const photographers = (await db.users.find({ where: { role: 'artist' } })).filter(
    (user) => user.status !== 'suspended' && user.status !== 'banned',
  );
  summary.recipients = photographers.length;

  let failuresInARow = 0;
  for (const user of photographers) {
    if (await db.auditLogs.findOne({ action: `${campaign.key}.sent`, entityId: user.id })) {
      summary.alreadySent += 1;
      continue;
    }

    const profile = await db.profiles.findOne({ userId: user.id });
    const result = await sendMail(
      campaign.message(user.email, greetingName(profile?.fullName, profile?.displayName)),
    );

    if (result.delivered) {
      failuresInARow = 0;
      summary.sent += 1;
      await recordAudit({ action: `${campaign.key}.sent`, entity: 'user', entityId: user.id });
    } else {
      failuresInARow += 1;
      summary.failed += 1;
      await recordAudit({
        action: `${campaign.key}.failed`,
        entity: 'user',
        entityId: user.id,
        meta: { reason: result.skippedReason ?? 'provider rejected or errored' },
      });
      if (failuresInARow >= HALT_AFTER_FAILURES) {
        summary.halted = true;
        summary.reason = result.skippedReason ?? 'the provider refused the last messages - see the server log';
        break;
      }
    }

    await sleep(SPACING_MS);
  }

  return summary;
}

let running = false;

/** Sends any campaign that has an unanswered request. Never throws. */
export async function runPendingOneOffMail(): Promise<void> {
  if (running) return;
  running = true;

  try {
    for (const campaign of CAMPAIGNS) {
      const requested = await db.auditLogs.count({ action: `${campaign.key}.requested` });
      if (!requested) continue;

      const answered =
        (await db.auditLogs.count({ action: `${campaign.key}.completed` })) +
        (await db.auditLogs.count({ action: `${campaign.key}.halted` }));
      if (answered >= requested) continue;

      // Left unanswered on purpose: the request should run once mail works.
      if (!env.mailConfigured) {
        logger.warn(`One-off mail "${campaign.key}" is waiting: no mail provider is configured`);
        continue;
      }

      logger.info(`One-off mail "${campaign.key}": starting`);
      const summary = await sendCampaign(campaign);
      await recordAudit({
        action: `${campaign.key}.${summary.halted ? 'halted' : 'completed'}`,
        entity: 'system',
        meta: summary,
      });
      logger.info(`One-off mail "${campaign.key}": ${JSON.stringify(summary)}`);
    }
  } catch (error) {
    logger.error('One-off mail check failed', error);
  } finally {
    running = false;
  }
}

/** Checks a minute after boot, then every five minutes. */
export function startOneOffMail(): void {
  setTimeout(() => void runPendingOneOffMail(), 60_000).unref();
  setInterval(() => void runPendingOneOffMail(), 5 * 60_000).unref();
}
