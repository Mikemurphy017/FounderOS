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
  if (leads < minLead && acceptance >= minAccept && replies >= minReply)
    result.push(
      "Engagement meets both benchmarks but leads are below target. Review objections and test a new hook.",
    );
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
