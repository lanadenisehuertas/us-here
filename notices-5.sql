-- Run once after notices-4.sql. The Android app hears through Firebase Cloud Messaging, because the web view it draws the site in
-- can't take web pushes. Its phone is saved as "fcm:" and the phone's Firebase token, with "fcm" in place of the two web keys.
begin;

alter table public.notice_devices drop constraint notice_devices_endpoint_check,
  drop constraint notice_devices_p256dh_check,
  drop constraint notice_devices_auth_check;
alter table public.notice_devices add constraint notice_devices_address_check check (
  (endpoint ~ '^https://' and length(endpoint) <= 1000 and p256dh ~ '^[A-Za-z0-9_-]{80,100}$' and auth ~ '^[A-Za-z0-9_-]{16,40}$')
  or (endpoint ~ '^fcm:[A-Za-z0-9_:-]+$' and length(endpoint) between 24 and 504 and p256dh = 'fcm' and auth = 'fcm'));

commit;
