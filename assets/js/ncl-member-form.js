// The membership registration questions, as the admin form builder stores them.
// The live form comes from the database (Admin > Forms > Membership Registration); this copy is the
// fallback the registration page (join.html) shows until it loads.
const q = (id, type, label, extra = {}) => ({ id, type, label, required: false, width: 'full', maps_to: id, locked: true, ...extra });

export const MEMBER_FIELDS = [
  q('first_name', 'short', 'First name', { required: true, width: 'half', autocomplete: 'given-name' }),
  q('last_name', 'short', 'Last name', { required: true, width: 'half', autocomplete: 'family-name' }),
  q('email', 'email', 'Email', { required: true, width: 'half', autocomplete: 'email' }),
  q('phone', 'phone', 'Phone', { width: 'half', autocomplete: 'tel' }),
  q('gender', 'dropdown', 'Gender', { required: true, width: 'half', options: [
    { value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }, { value: 'prefer_not_to_say', label: 'Prefer not to say' }] }),
  q('age_range', 'dropdown', 'Age range', { required: true, width: 'half', options: [
    { value: '18-24', label: '18 to 24' }, { value: '25-34', label: '25 to 34' }, { value: '35-44', label: '35 to 44' },
    { value: '45-54', label: '45 to 54' }, { value: '55-64', label: '55 to 64' }, { value: '65+', label: '65 or over' }] }),
  q('occupation', 'short', 'Occupation', { autocomplete: 'organization-title' }),
  q('address_line1', 'short', 'Address', { required: true, autocomplete: 'address-line1' }),
  q('address_line2', 'short', 'Address line 2', { autocomplete: 'address-line2' }),
  q('city', 'short', 'Town or city', { required: true, width: 'half', autocomplete: 'address-level2', default: 'Leeds' }),
  q('postcode', 'short', 'Postcode', { required: true, width: 'half', autocomplete: 'postal-code' }),
  q('plan_id', 'plan', 'Membership type', { required: true, width: 'half' }),
  q('connection', 'dropdown', 'Connection to Nigeria', { required: true, width: 'half', options: [
    { value: 'birth', label: 'Nigerian by birth' }, { value: 'ancestry', label: 'Nigerian by ancestry and descent' },
    { value: 'marriage', label: 'By marriage' }, { value: 'naturalisation', label: 'By naturalisation' }, { value: 'adoption', label: 'By adoption' }] }),
  q('consent_updates', 'consent', 'Send me NCL news and updates by email. You can stop these at any time.'),
  q('privacy', 'consent', 'I agree to NCL keeping my details to manage my membership, as set out in the privacy policy.', { required: true }),
];

// The membership types, as in Admin > Settings, for when they cannot be loaded.
export const MEMBER_PLANS = [
  { id: 'individual', name: 'Individual' },
  { id: 'family', name: 'Family', covers_family: true },
  { id: 'student', name: 'Student' },
];

// A family membership lists the other people in it. The database accepts only these values.
export const FAMILY_RELATIONSHIPS = [
  { value: 'partner', label: 'Spouse or partner' },
  { value: 'child', label: 'Child' },
  { value: 'parent', label: 'Parent' },
  { value: 'sibling', label: 'Brother or sister' },
  { value: 'other', label: 'Other relative' },
];
export const FAMILY_AGES = [
  { value: 'under-5', label: 'Under 5' }, { value: '5-11', label: '5 to 11' }, { value: '12-17', label: '12 to 17' },
  { value: '18-24', label: '18 to 24' }, { value: '25-34', label: '25 to 34' }, { value: '35-44', label: '35 to 44' },
  { value: '45-54', label: '45 to 54' }, { value: '55-64', label: '55 to 64' }, { value: '65+', label: '65 or over' },
];
export const FAMILY_LIMIT = 10;
