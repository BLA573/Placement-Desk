import { useRef, useState } from 'react';
import { ArrowLeft, Camera, FileImage, LockKeyhole } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { PageHeading } from '../components/shared';
import { Button } from '../components/ui/button';
import { DocumentReview } from '../components/document-review';
import type { PlacementCase, Worker } from '../domain/model';
import { issueTitles } from '../domain/document-reading';
import { fictionalPhotos } from '../lib/sample-photos';
import { useIntakePhotos, type IntakePhoto } from '../lib/use-intake-photos';
import { useDemo } from '../store';
import { NotFound } from './not-found';

export function DocumentIntake() {
  const { caseId } = useParams();
  const { data } = useDemo();
  const existing = caseId ? data.cases.find(placement => placement.id === caseId) : undefined;
  if (caseId && !existing) return <NotFound />;
  return <Session key={caseId ?? 'new'} existing={existing} worker={data.workers.find(candidate => candidate.id === existing?.workerId)} />;
}

function Session({ existing, worker }: { existing?: PlacementCase; worker?: Worker }) {
  const [start] = useState(() => ({ id: existing?.id ?? crypto.randomUUID(), employerType: existing?.employerType,
    baseline: existing && worker ? { name: worker.name, passport: worker.passport, workerId: worker.id, visaExpiry: existing.visaExpiry } : undefined }));
  const { pages, working, error, add, remove, chooseType, stop } = useIntakePhotos();
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const retake = useRef<HTMLInputElement>(null);
  const replacement = useRef<IntakePhoto | undefined>(undefined);
  const busy = !!working;
  const back = existing ? `/cases/${existing.id}` : '/cases/new';
  const manual = existing ? `/cases/${existing.id}/edit` : '/cases/new';
  const pick = (input: HTMLInputElement, replace?: IntakePhoto) => {
    const files = Array.from(input.files ?? []); input.value = '';
    if (files.length) void add(files, replace);
  };
  return <>
    <Link className="back-link" to={back}><ArrowLeft /> {existing ? 'Back to placement' : 'Back to manual form'}</Link>
    <PageHeading eyebrow={existing ? `Placement #${existing.number} · ${start.baseline?.name}` : 'New placement'} title={existing ? 'Add documents' : 'Fill from a photo'} description="Read one worker’s passport and visa photos. Review the printed details before saving." />
    <div className="intake-layout">
      <section className="panel intake-photos" aria-labelledby="photos-title">
        <div className="intake-heading"><h2 id="photos-title">Document photos</h2><p>Use fictional documents only. Choose one clear page per photo, with English labels and Latin-script names.</p></div>
        <div className="intake-picker">
          <div className="intake-buttons"><Button type="button" disabled={busy || pages.length >= 4} onClick={() => gallery.current?.click()}><FileImage /> Choose photos</Button><Button type="button" variant="outline" disabled={busy || pages.length >= 4} onClick={() => camera.current?.click()}><Camera /> Take a photo</Button></div>
          <small>JPG or PNG · up to 12 MB each · 4 photos per review</small>
          {!pages.length && <button className="intake-text-button" disabled={busy} onClick={() => void add(fictionalPhotos)}>Try fictional photos</button>}
          <input hidden type="file" aria-label="Choose document photos" ref={gallery} multiple accept="image/jpeg,image/png" onChange={event => pick(event.currentTarget)} />
          <input hidden type="file" aria-label="Capture a document photo" ref={camera} capture="environment" accept="image/jpeg,image/png" onChange={event => pick(event.currentTarget)} />
          <input hidden type="file" aria-label="Replacement photo" ref={retake} accept="image/jpeg,image/png" onChange={event => pick(event.currentTarget, replacement.current)} />
        </div>
        <div className="intake-progress" role="status">{working || (pages.length ? `${pages.length} ${pages.length === 1 ? 'photo' : 'photos'} reviewed` : '')}{busy && <button className="intake-text-button" onClick={stop}>Stop reading</button>}</div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {pages.map(page => <article className="intake-page" key={page.id}>
          <h3>{page.label} <span>· {page.reading.kind === 'unknown' ? issueTitles[page.reading.issue ?? 'unclear-type'] : page.reading.kind === 'visa' ? 'Visa' : 'Passport'}</span></h3>
          {page.reading.notes.map(note => <p key={note}>{note}</p>)}
          {page.reading.choices && <div className="intake-buttons">{page.reading.choices.map(kind => <Button type="button" size="sm" variant="outline" disabled={busy} key={kind} onClick={() => chooseType(page.id, kind)}>Review as {kind}</Button>)}</div>}
          {page.original && <button className="intake-text-button" disabled={busy} onClick={() => chooseType(page.id)}>Undo document type</button>}
          {page.url && <details id={`preview-${page.id}`}><summary>View {page.label.toLowerCase()}</summary><img src={page.url} alt={`${page.label} submitted for comparison`} /></details>}
          <div className="intake-buttons"><button className="intake-text-button" disabled={busy} aria-label={`Retake ${page.label}`} onClick={() => { replacement.current = page; retake.current?.click(); }}>Retake</button><button className="intake-text-button" disabled={busy} aria-label={`Skip ${page.label}`} onClick={() => remove(page)}>Skip</button></div>
        </article>)}
        <p className="intake-privacy"><LockKeyhole /> Photos are read on this device, not uploaded or kept. Only confirmed case fields are saved in this browser.</p>
      </section>
      <section className="panel intake-results" aria-labelledby="review-title">
        <div className="intake-heading"><h2 id="review-title">Review details</h2><p>{pages.length ? 'Compare the suggestions with their source. Skip any page that belongs to someone else.' : 'Your suggested fields will appear here. A passport alone is enough to begin.'}</p></div>
        {pages.length > 0 && <DocumentReview pages={pages} busy={busy} caseId={start.id} baseline={start.baseline} originalRoute={start.employerType} />}
        <div className="intake-manual"><Link to={manual}>Enter manually instead</Link></div>
      </section>
    </div>
  </>;
}
