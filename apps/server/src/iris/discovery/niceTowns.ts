/**
 * Target towns for Iris discovery. NOT ultra-elite enclaves (those restaurants
 * all have websites) — the tier below: pleasant, walkable, comfortably-affluent
 * towns across the US where independent delis, diners, cafes and pizzerias still
 * often skip a real website. Affluence signal lives here (the town), so the
 * discovery filter no longer gates on restaurant price tier.
 *
 * Scattered yield is expected: each town contributes only its handful of
 * emailable no-website spots, so the list is broad on purpose. Add/prune freely;
 * zips just steer the Places text search, so a slightly-off zip is low-harm.
 */
export const NICE_TOWN_ZIPS: Array<{ zip: string; town: string; state: string }> = [
  // New York (non-elite nice)
  { zip: "12508", town: "Beacon", state: "NY" },
  { zip: "10960", town: "Nyack", state: "NY" },
  { zip: "10516", town: "Cold Spring", state: "NY" },
  { zip: "12866", town: "Saratoga Springs", state: "NY" },
  { zip: "14850", town: "Ithaca", state: "NY" },
  { zip: "13326", town: "Cooperstown", state: "NY" },
  { zip: "12572", town: "Rhinebeck", state: "NY" },
  { zip: "12561", town: "New Paltz", state: "NY" },
  { zip: "12534", town: "Hudson", state: "NY" },
  // Connecticut
  { zip: "06460", town: "Milford", state: "CT" },
  { zip: "06824", town: "Fairfield", state: "CT" },
  { zip: "06355", town: "Mystic", state: "CT" },
  { zip: "06437", town: "Guilford", state: "CT" },
  // Massachusetts
  { zip: "01060", town: "Northampton", state: "MA" },
  { zip: "01002", town: "Amherst", state: "MA" },
  { zip: "01970", town: "Salem", state: "MA" },
  { zip: "01950", town: "Newburyport", state: "MA" },
  { zip: "01230", town: "Great Barrington", state: "MA" },
  { zip: "01742", town: "Concord", state: "MA" },
  // Rhode Island / Vermont / NH / Maine
  { zip: "02840", town: "Newport", state: "RI" },
  { zip: "05401", town: "Burlington", state: "VT" },
  { zip: "05602", town: "Montpelier", state: "VT" },
  { zip: "03801", town: "Portsmouth", state: "NH" },
  { zip: "03755", town: "Hanover", state: "NH" },
  { zip: "04101", town: "Portland", state: "ME" },
  { zip: "04843", town: "Camden", state: "ME" },
  // New Jersey
  { zip: "07042", town: "Montclair", state: "NJ" },
  { zip: "08540", town: "Princeton", state: "NJ" },
  { zip: "07701", town: "Red Bank", state: "NJ" },
  { zip: "08108", town: "Collingswood", state: "NJ" },
  { zip: "08204", town: "Cape May", state: "NJ" },
  // Pennsylvania
  { zip: "18901", town: "Doylestown", state: "PA" },
  { zip: "16801", town: "State College", state: "PA" },
  { zip: "17602", town: "Lancaster", state: "PA" },
  { zip: "19380", town: "West Chester", state: "PA" },
  { zip: "18938", town: "New Hope", state: "PA" },
  // Maryland / Virginia / DC-adjacent
  { zip: "21401", town: "Annapolis", state: "MD" },
  { zip: "21701", town: "Frederick", state: "MD" },
  { zip: "22902", town: "Charlottesville", state: "VA" },
  { zip: "23185", town: "Williamsburg", state: "VA" },
  { zip: "24401", town: "Staunton", state: "VA" },
  { zip: "20176", town: "Leesburg", state: "VA" },
  // Carolinas
  { zip: "28801", town: "Asheville", state: "NC" },
  { zip: "27514", town: "Chapel Hill", state: "NC" },
  { zip: "28401", town: "Wilmington", state: "NC" },
  { zip: "29601", town: "Greenville", state: "SC" },
  { zip: "29902", town: "Beaufort", state: "SC" },
  // Georgia / Florida
  { zip: "31401", town: "Savannah", state: "GA" },
  { zip: "30601", town: "Athens", state: "GA" },
  { zip: "30030", town: "Decatur", state: "GA" },
  { zip: "32789", town: "Winter Park", state: "FL" },
  { zip: "32084", town: "St. Augustine", state: "FL" },
  { zip: "33444", town: "Delray Beach", state: "FL" },
  { zip: "34236", town: "Sarasota", state: "FL" },
  // Tennessee / Ohio / Michigan
  { zip: "37064", town: "Franklin", state: "TN" },
  { zip: "45056", town: "Oxford", state: "OH" },
  { zip: "44022", town: "Chagrin Falls", state: "OH" },
  { zip: "45387", town: "Yellow Springs", state: "OH" },
  { zip: "48104", town: "Ann Arbor", state: "MI" },
  { zip: "49684", town: "Traverse City", state: "MI" },
  { zip: "49770", town: "Petoskey", state: "MI" },
  // Midwest
  { zip: "53703", town: "Madison", state: "WI" },
  { zip: "53012", town: "Cedarburg", state: "WI" },
  { zip: "55082", town: "Stillwater", state: "MN" },
  { zip: "55057", town: "Northfield", state: "MN" },
  { zip: "60201", town: "Evanston", state: "IL" },
  { zip: "61036", town: "Galena", state: "IL" },
  { zip: "60302", town: "Oak Park", state: "IL" },
  { zip: "47401", town: "Bloomington", state: "IN" },
  { zip: "63301", town: "St. Charles", state: "MO" },
  { zip: "65201", town: "Columbia", state: "MO" },
  { zip: "52240", town: "Iowa City", state: "IA" },
  // Mountain West / Southwest
  { zip: "80302", town: "Boulder", state: "CO" },
  { zip: "80524", town: "Fort Collins", state: "CO" },
  { zip: "81301", town: "Durango", state: "CO" },
  { zip: "84060", town: "Park City", state: "UT" },
  { zip: "87501", town: "Santa Fe", state: "NM" },
  { zip: "87571", town: "Taos", state: "NM" },
  { zip: "86001", town: "Flagstaff", state: "AZ" },
  { zip: "86336", town: "Sedona", state: "AZ" },
  { zip: "86301", town: "Prescott", state: "AZ" },
  // Texas
  { zip: "78624", town: "Fredericksburg", state: "TX" },
  { zip: "78626", town: "Georgetown", state: "TX" },
  { zip: "75069", town: "McKinney", state: "TX" },
  { zip: "78006", town: "Boerne", state: "TX" },
  // Pacific Northwest
  { zip: "97701", town: "Bend", state: "OR" },
  { zip: "97520", town: "Ashland", state: "OR" },
  { zip: "97031", town: "Hood River", state: "OR" },
  { zip: "98225", town: "Bellingham", state: "WA" },
  { zip: "99362", town: "Walla Walla", state: "WA" },
  { zip: "98368", town: "Port Townsend", state: "WA" },
  // California
  { zip: "93401", town: "San Luis Obispo", state: "CA" },
  { zip: "93101", town: "Santa Barbara", state: "CA" },
  { zip: "94559", town: "Napa", state: "CA" },
  { zip: "95448", town: "Healdsburg", state: "CA" },
  { zip: "93921", town: "Carmel", state: "CA" },
  { zip: "93023", town: "Ojai", state: "CA" },
  { zip: "95959", town: "Nevada City", state: "CA" },
  { zip: "91711", town: "Claremont", state: "CA" },
];
