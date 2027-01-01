-- Many subcontracts want written notice within a set number of days. The job
-- holds the number, and the extra holds the day notice was sent.
alter table jobs add column notice_days integer check (notice_days between 1 and 120);
alter table extras add column notice_sent_on date;
