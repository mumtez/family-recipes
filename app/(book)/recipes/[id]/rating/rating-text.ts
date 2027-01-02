/** "4.5 out of 5, from 6 ratings" */
export const ratingText = (average: number, count: number) =>
  `${average} out of 5, from ${count} ${count === 1 ? "rating" : "ratings"}`;
