// The billing state spellings the server accepts (helpers/indianLocationsData
// INDIAN_STATES in the Floot project). Keep the two lists in step.
export const INDIAN_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Andaman and Nicobar Islands",
  "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Jammu and Kashmir",
  "Ladakh",
  "Lakshadweep",
  "Puducherry",
] as const;

export const isIndianState = (value: unknown): boolean =>
  typeof value === "string" &&
  (INDIAN_STATES as readonly string[]).includes(value);

/**
 * Not a real name: the `User_<id>` that OTP sign-in gives new accounts, or a
 * phone number (10 to 13 digits, with or without +91, spaces and dashes). Keep
 * it in step with helpers/isPlaceholderDisplayName in the Floot project.
 */
export const isPlaceholderName = (name: string | null | undefined) =>
  !name ||
  /^user[_\s]|^\+?([\s().-]*[0-9]){10,13}[\s().-]*$/i.test(name.trim());
