import { describe, expect, it } from 'vitest';
import { matchHolder, printedDate, readDocument, selectDocumentType } from './document-reading';
import { passportEvidence, visaEvidence, type ReadPage } from './document-evidence';

const read = (text: string, confidence = 98) => readDocument(text.split('\n').map(line => ({ text: line, confidence })));
const page = (id: string, text: string): ReadPage => ({ id, label: id, reading: read(text) });
const passport = page('First', 'PASSPORT\nGiven names: Hana\nSurname: Example\nPassport no.: DEMO-7842\nDate of expiry: 2035-01-01');
const visa = page('Second', 'ENTRY VISA\nHolder name: Example Hana\nPassport number: DEMO-7842\nValid until: 2030-11-26');
const identity = { name: 'Hana Example', passport: 'DEMO-7842' };

describe('printed evidence', () => {
  it('reads labeled names and numbers and never treats passport expiry as visa expiry', () => {
    expect(passport.reading.name?.value).toBe(identity.name);
    expect(passport.reading.passport?.value).toBe(identity.passport);
    expect(passport.reading.expiry).toBeUndefined();
    expect(read('PASSPORT\nFull name\nHana Example').name?.source).toBe('Full name · Hana Example');
    expect(read('PASSPORT\nPassport no: DEMO-7842', 55).passport?.check).toBe(true);
  });
  it('checks the printed number against the passport machine-readable number', () => {
    const mrz = 'P<UTOEXAMPLE<<HANA<<<<<<<<<<<<<<<<<<<<<<<<<<\nL898902C36UTO7408122F1204159ZE184226B<<<<<10';
    expect(read(mrz).passport).toMatchObject({ value: 'L898902C3', check: false });
    expect(read(mrz.replace('C36UTO', 'C37UTO')).passport?.check).toBe(true);
    expect(read(`Passport no: DEMO-7842\n${mrz}`).identityConflict).toBe(true);
    const damaged = read(mrz.replace('EXAMPLE<<HANA', 'EXAMPLE<4ANA'));
    expect(damaged).toMatchObject({ kind: 'passport', passport: { value: 'L898902C3' } });
    expect(damaged.name).toBeUndefined();
  });
  it('requires an authoritative expiry; rejects duration, issue, passport expiry and applications', () => {
    expect(visa.reading.expiry).toMatchObject({ value: '2030-11-26', source: 'Valid until: 2030-11-26' });
    expect(read('VISA\nPassport expiry: 2040-05-05\nDate of issue: 2026-11-01\nDuration: 90 days').expiry).toBeUndefined();
    expect(read('VISA\nPassport details\nExpiry date: 2040-05-05').expiry).toBeUndefined();
    expect(read('VISA\nVisa expiry: 2028-02-29\nValid until: 2029-02-28').expiry).toBeUndefined();
    expect(read('Visa application\nVisa no.: 234567\nValid until: 2030-11-26').kind).toBe('unknown');
    expect(read('Contract\nPassport no: DEMO-7842').kind).toBe('unknown');
  });
  it('never guesses a day/month order or an invalid calendar date', () => {
    for (const value of ['02/03/2030', '2030-02-30', '1448-05-10', 'ninety days', 'April 2030']) expect(printedDate(value)).toBeNull();
    for (const value of ['2030-11-26', '26/11/2030', '11/26/2030', '26 Nov 2030', 'November 26, 2030']) expect(printedDate(value)).toBe('2030-11-26');
  });
  it('matches holder across upload orders; conflicts override a good number or an edited name', () => {
    for (const pages of [[passport, visa], [visa, passport]]) expect(visaEvidence(pages, identity, passportEvidence(pages)).page).toBe(visa);
    const wrong = page('Wrong', 'VISA\nPassport no.: DEMO-1199\nFull name: Hana Example\nValid until: 2031-01-01');
    expect(visaEvidence([passport, wrong], { ...identity, passport: 'DEMO-1199' }, { page: passport }).page).toBeUndefined();
    expect(matchHolder(visa.reading, { ...identity, name: 'Different Person' })).toBe('conflict');
    expect(passportEvidence([passport], { ...identity, passport: 'OTHER-234' }).problem).toBeTruthy();
    expect(visaEvidence([visa], identity, {}, identity).page).toBe(visa);
  });
  it('sets aside multiple documents and missing identities; name-only dates need a check', () => {
    expect(passportEvidence([passport, passport]).page).toBeUndefined();
    expect(visaEvidence([visa, visa], identity, {}).page).toBeUndefined();
    expect(visaEvidence([visa], { name: '', passport: '' }, {}).page).toBeUndefined();
    expect(visaEvidence([page('No holder', 'VISA\nVisa expiry: 2030-11-26')], identity, {}).page).toBeUndefined();
    expect(visaEvidence([page('Name only', 'VISA\nHolder name: Hana Example\nValid until: 2030-11-26')], identity, {}).checkHolder).toBe(true);
  });
  it('uses identity-page layout when the title is missing, without treating a visa passport-number label as a title', () => {
    const fields = 'Passport No.: DEMO-7842\nNom / Surname\nExample\nGiven name(s) / Prénoms\nHana\nDate of birth: 1999-01-01';
    expect(read(fields)).toMatchObject({ kind: 'passport', name: { value: 'Hana Example' } });
    expect(read(`Type of visa: Work\n${fields}\nValid until: 2031-11-26`)).toMatchObject({ kind: 'visa', expiry: { value: '2031-11-26' } });
    expect(read('Entry visa\nVisa application reference: 10001\nPassport #: DEMO-7842\nValid until: 2031-11-26')).toMatchObject({ kind: 'visa', passport: { value: 'DEMO-7842' } });
    expect(read('Please present your visa\nValid until: 2031-11-26').kind).toBe('unknown');
  });
  it('distinguishes unreadable, ambiguous, mixed, and non-issued pages; unsafe pages cannot be relabeled', () => {
    expect(read('... | —').issue).toBe('no-text');
    expect(read('Some text on a page').issue).toBe('unclear-type');
    for (const [header, issue] of [['PASSPORT\nENTRY VISA', 'mixed'], ['Application for a visa', 'unsupported'], ['Boarding pass', 'unsupported']]) {
      const reading = read(`${header}\nFull name: Hana Example\nPassport number: DEMO-7842\nValid until: 2030-11-26`);
      expect(reading.issue).toBe(issue); expect(selectDocumentType(reading, 'visa')).toBeUndefined();
    }
  });
  it('recovers printed identity only after choosing a type, never turns an unknown expiry into a visa date', () => {
    const unclear = read('Full name: Hana Example\nPassport number: DEMO-7842\nValid until: 2030-11-26');
    expect(unclear).toMatchObject({ kind: 'unknown', choices: ['passport', 'visa'] });
    expect(selectDocumentType(unclear, 'passport')).toMatchObject({ kind: 'passport', name: { check: true }, passport: { check: true } });
    expect(selectDocumentType(unclear, 'visa')?.expiry).toBeUndefined();
    expect(read('Passport no: DEMO-7842\nBooking reference: QWERTY').choices).toBeUndefined();
  });
});
