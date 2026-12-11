/** "Good morning" until noon, "Good afternoon" until 6pm, then "Good evening", by the reader's own clock. */
export const greeting = (hour = new Date().getHours()) =>
  hour >= 4 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 18 ? 'Good afternoon' : 'Good evening'
