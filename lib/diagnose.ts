export function needsHook(
  days: number,
  acceptance: number,
  replies: number,
  leads: number,
  [start, end, a, r, l]: number[],
) {
  return (
    days >= start &&
    days <= end &&
    acceptance >= a &&
    acceptance <= 100 &&
    replies >= r &&
    replies <= 100 &&
    leads >= 0 &&
    leads < l &&
    Number.isInteger(leads)
  );
}
export const hookAction =
  "Test a new message hook first. Keep the audience unchanged and use the objections in the replies to shape the new opening.";
export function diagnose(
  days: number,
  acceptance: number,
  replies: number,
  leads: number,
  booked: number,
  [start, end, minAccept, minReply, minLead]: number[],
) {
  if (
    ![days, acceptance, replies, leads, booked].every(
      (n) => Number.isFinite(n) && n >= 0,
    ) ||
    ![days, leads, booked].every(Number.isInteger) ||
    !days ||
    acceptance > 100 ||
    replies > 100 ||
    booked > leads
  )
    throw Error(
      "Use valid percentages and whole counts. Bookings must come from these leads.",
    );
  if (days < start)
    return `Early signal. Allow ${start}–${end} days before changing the campaign.`;
  if (days > end)
    return `Use a ${start}–${end} day launch window to compare against these benchmarks.`;
  const result = [];
  if (acceptance < minAccept)
    result.push(
      "Check audience fit and reply quality before changing targeting.",
    );
  if (replies < minReply)
    result.push("Review whether the opener speaks to the audience’s problem.");
  if (
    needsHook(days, acceptance, replies, leads, [
      start,
      end,
      minAccept,
      minReply,
      minLead,
    ])
  )
    result.push(hookAction);
  if (leads > booked)
    result.push(
      "Check scheduling for " +
        (leads - booked) +
        " unbooked agreements before attributing the gap to copy.",
    );
  if (!result.length)
    result.push(
      "The launch benchmarks are met. Keep tracking attendance separately.",
    );
  return result.join(" ");
}
