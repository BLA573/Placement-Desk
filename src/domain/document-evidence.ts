import { matchHolder, type Identity, type Reading } from './document-reading';

export type ReadPage = { id: string; label: string; reading: Reading };
type Evidence = { page?: ReadPage; problem?: string; checkHolder?: boolean };

export function passportEvidence(pages: ReadPage[], saved?: Identity): Evidence {
  const passports = pages.filter(page => page.reading.kind === 'passport');
  if (passports.length > 1) return { problem: 'There is more than one passport. Keep only the page for this worker.' };
  const page = passports[0];
  if (!page) return {};
  if (page.reading.identityConflict) return { problem: `${page.label} is set aside: its printed identity readings disagree.` };
  if (saved && !['number', 'name'].includes(matchHolder(page.reading, saved))) return { problem: `${page.label} is set aside: this passport could not be matched to the saved worker.` };
  return { page };
}

export function visaEvidence(pages: ReadPage[], identity: Identity, passport: Evidence, saved?: Identity): Evidence {
  const visas = pages.filter(page => page.reading.kind === 'visa');
  if (visas.length > 1) return { problem: 'There is more than one visa. Keep only the one whose expiry you want to use.' };
  const page = visas[0];
  if (!page) return {};
  const reading = page.reading;
  const printedPassport = passport.page?.reading;
  const printedIdentity = printedPassport && { name: printedPassport.name?.value ?? '', passport: printedPassport.passport?.value ?? '' };
  const match = matchHolder(reading, identity);
  if (passport.problem || match === 'conflict' || (saved && matchHolder(reading, saved) === 'conflict') || (printedIdentity && matchHolder(reading, printedIdentity) === 'conflict')) {
    return { problem: `${page.label} is set aside: the holder details conflict. No expiry from this visa will be used.` };
  }
  if (match === 'unknown') return { problem: `${page.label} is set aside until its holder can be matched. Add the passport or enter a matching printed name or passport number.` };
  return { page, checkHolder: match === 'name' || reading.name?.check || reading.passport?.check };
}
