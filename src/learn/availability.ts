// Shared with the API so direct links cannot bypass the studio navigation.
const upcoming = new Set(["Library", "Exams", "Together"]);
export const available = (section: string) => !upcoming.has(section);
