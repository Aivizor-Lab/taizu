-- Encrypted text is longer than plain text, so these length limits must be wider.
-- The app still limits folder names to 60 characters and memories to 300 before encrypting.
alter table public.folders drop constraint if exists folders_name_check;
alter table public.folders add constraint folders_name_check check (char_length(name) between 1 and 600);

alter table public.memories drop constraint if exists memories_content_check;
alter table public.memories add constraint memories_content_check check (char_length(content) between 1 and 2400);
