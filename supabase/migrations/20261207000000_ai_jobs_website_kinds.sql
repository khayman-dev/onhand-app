-- AI use: pattern website reads and searches count too (core).
-- Architecture Section 6, decision 0018. Part of M3b.
--
-- website: a pattern's web page and its linked chart PDFs read into a
-- proposal (CAP-5). website_search: a search for a pattern's website from
-- its brand, name, and number (CAP-11). Both count toward the monthly AI
-- limit like voice and sleeve reads (BETA-5).

alter table public.ai_jobs drop constraint ai_jobs_kind_valid;
alter table public.ai_jobs add constraint ai_jobs_kind_valid
  check (kind in ('voice', 'voice_text', 'sleeve', 'website', 'website_search'));

comment on column public.ai_jobs.kind is
  'voice: a recording turned into text and details. voice_text: the same text read again for another item type. sleeve: a pattern sleeve read. website: a pattern website read. website_search: a search for a pattern''s website.';
