// All currency inputs are whole PKR for one operating month.
export const example = {
  sites: 4,
  visits: 6,
  perVisit: 350,
  hours: 24,
  perHour: 400,
  overhead: 4000,
  offer: 28000,
};
export type Cost = typeof example;
export function budget(input: Cost) {
  const { sites, visits, perVisit, hours, perHour, overhead, offer } = input;
  if (
    Object.values(input).some(
      (x) => !Number.isSafeInteger(x) || x < 0 || x > 10000000,
    ) ||
    sites < 1 ||
    sites > 100 ||
    visits < 1 ||
    visits > 31 ||
    hours > 744
  )
    return;
  const count = sites * visits,
    field = count * perVisit,
    coord = hours * perHour,
    total = field + coord + overhead;
  const extra = sites * 2 * perVisit;
  return {
    count,
    field,
    coord,
    total,
    perSite: Math.ceil(total / sites),
    balance: offer - total,
    extra,
    totalWithExtra: total + extra,
    extraBalance: offer - total - extra,
  };
}
