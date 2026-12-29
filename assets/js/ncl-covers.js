// Event photos: every event uses a real Nigerian Community Leeds photo.
// Events with their own uploaded photo keep it; the 2027 programme's illustrated
// covers and events with no photo are matched to NCL's own event photographs.
const U = 'https://nigerialeeds.org.uk/wp-content/uploads/';
const PHOTO = {
  trophy: `${U}2020/03/img_1047-1024x683.jpg`,      // LACoN trophy celebration
  team: `${U}2020/03/img_0846-1024x683.jpg`,        // football team huddle
  group: `${U}2020/03/img_0906-1024x683.jpg`,       // members at LACoN
  champions: `${U}2020/03/img_1036-1024x683.jpg`,   // LACoN winners
  youth: `${U}2020/03/img_0870-1024x683.jpg`,       // young members at an NCL event
  match: `${U}2020/03/img_0935-1024x683.jpg`,       // junior football match
  classroom: `${U}2012/03/IMG_20140524_121127.jpg`, // Excel@NCL Saturday school
  hall: `${U}2012/03/IMG_20140524_142056.jpg`,      // NCL community gathering in a hall
  families: `${U}2012/03/IMG_20140524_151326.jpg`,  // children and parents at an NCL day
  crowd: `${U}2016/07/IMG_1654-1024x768.jpg`,       // supporters cheering at LACoN
  gala: `${U}2020/03/IMG_1128-1024x768.jpg`,        // guests at the NCL gala night
};

const BY_SLUG = {
  'black-history-month-2023': PHOTO.families,
  'nigeria-independence-day-2023': PHOTO.crowd,
  'annual-gala-fundraising-2025': PHOTO.gala,
  'excel-ncl-open-day-2027': PHOTO.families,
  'black-mens-health-seminar-2027': PHOTO.group,
  'ncl-general-meeting-february-2027': PHOTO.hall,
  'international-womens-day-2027': PHOTO.gala,
  'welfare-food-share-march-2027': PHOTO.families,
  'ncl-general-meeting-may-2027': PHOTO.hall,
  'childrens-day-2027': PHOTO.families,
  'gala-night-2027': PHOTO.gala,
  'youth-games-bbq-day-2027': PHOTO.youth,
  'lacon-senior-2027': PHOTO.team,
  'family-seaside-day-trip-2027': PHOTO.families,
  'family-fun-day-2027': PHOTO.families,
  'ncl-general-meeting-august-2027': PHOTO.hall,
  'leeds-west-indian-carnival-2027': PHOTO.crowd,
  'black-history-month-2027': PHOTO.crowd,
  'nigeria-independence-cultural-day-2027': PHOTO.crowd,
  'ncl-agm-and-elections-2027': PHOTO.hall,
  'international-mens-day-2027': PHOTO.youth,
  'christmas-food-giveaway-2027': PHOTO.families,
  'lacon-junior-2027': PHOTO.match,
  'safeguarding-health-wellbeing-webinar-2027': PHOTO.hall,
  'welcome-new-nigerian-students-2027': PHOTO.youth,
  'educational-seminar-2027': PHOTO.hall,
  'fundraising-gala-2026': PHOTO.gala,
  lacon: PHOTO.trophy,
  'festive-food-box': PHOTO.families,
  'excel-ncl-saturday-school': PHOTO.classroom,
};

const BY_CATEGORY = [
  [/^Sport/i, PHOTO.team],
  [/^Education/i, PHOTO.classroom],
  [/^Members/i, PHOTO.hall],
  [/^Women/i, PHOTO.gala],
  [/^Welfare/i, PHOTO.families],
  [/^Fundraising/i, PHOTO.gala],
  [/^Family/i, PHOTO.families],
  [/^Celebration/i, PHOTO.crowd],
  [/^Heritage/i, PHOTO.crowd],
  [/^Youth/i, PHOTO.youth],
  [/^Health/i, PHOTO.group],
  [/House/i, PHOTO.gala],
];

// The illustrated programme covers stored with the 2027 events are swapped for NCL photos.
const isProgrammeCover = (url) => /\/site-media\/events\/2027\//.test(url || '');

export function eventCover(event) {
  if (event?.slug && BY_SLUG[event.slug]) return BY_SLUG[event.slug];
  if (event?.image_url && !isProgrammeCover(event.image_url)) return event.image_url;
  const category = String(event?.category || '');
  const hit = BY_CATEGORY.find(([pattern]) => pattern.test(category));
  return hit ? hit[1] : PHOTO.families;
}
