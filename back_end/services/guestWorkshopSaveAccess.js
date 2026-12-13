export function guestWorkshopSaveAccess(existing, guest) {
  if (!existing) return guest ? 'invalid_link' : 'new_guest';
  if (existing.user_type !== 'guest') return 'existing_user';
  if (!guest) return 'guest_link_required';
  return Number(existing.user_id) === Number(guest.userId) ? 'returning_guest' : 'invalid_link';
}
