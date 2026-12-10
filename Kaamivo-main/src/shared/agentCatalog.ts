import type { AgentKey } from "./agents";

export type AgentProfile = {
  name: string;
  role: string;
  color: string;
  task: string;
  story: {
    time: string;
    first: string;
    second: string;
    action: string;
    done: string;
  };
};

export const agentCatalog: Record<AgentKey, AgentProfile> = {
  research: {
    name: "Atlas",
    role: "Research",
    color: "#7da8ff",
    task: "Your next customer, in focus",
    story: {
      time: "8:00 AM",
      first:
        "I found five design-led teams hiring for brand work this month. Northstar Studio is the strongest fit.",
      second:
        "Their brief is ready with team size, recent launches and a suggested opener. Should I add them to your pipeline?",
      action: "Add to pipeline",
      done: "Added Northstar Studio to your pipeline, with the brief attached for Sales.",
    },
  },
  sales: {
    name: "Leo",
    role: "Sales",
    color: "#73d4b1",
    task: "Turn interest into a next step",
    story: {
      time: "9:00 AM",
      first:
        "Three open deals have gone quiet for more than a week. Northstar asked for pricing details and is still waiting.",
      second:
        "I've drafted all three follow-ups with the pricing sheet attached. Holding them until you say send.",
      action: "Send them",
      done: "Sent all three. I'll let you know the moment anyone replies.",
    },
  },
  marketing: {
    name: "Nova",
    role: "Marketing",
    color: "#efba79",
    task: "Make your next launch count",
    story: {
      time: "10:00 AM",
      first:
        "Your app launches in two weeks and there's no campaign on the calendar yet.",
      second:
        "I've drafted a seven-day plan: LinkedIn teaser, product walkthrough, then a live demo invite. Schedule it?",
      action: "Schedule it",
      done: "Scheduled. The first post goes out Monday at 10:00 AM.",
    },
  },
  email: {
    name: "Milo",
    role: "Email",
    color: "#b4a1fa",
    task: "A thoughtful follow-up, ready",
    story: {
      time: "9:30 AM",
      first:
        "Alex sat through your product demo yesterday but no recap has gone out yet.",
      second:
        "I've written a short, friendly follow-up with a recap and one clear next step. Want to send it?",
      action: "Send it",
      done: "Sent to Alex. I'll flag it here as soon as they reply.",
    },
  },
  text: {
    name: "Lexi",
    role: "Content",
    color: "#f296be",
    task: "Find the words that connect",
    story: {
      time: "11:00 AM",
      first:
        "You haven't posted on LinkedIn in three weeks, and your team just shipped two new features.",
      second:
        "Here's a short post about how small teams save hours with AI teammates. Ready to publish?",
      action: "Publish",
      done: "Published. I'll share how it's doing tomorrow morning.",
    },
  },
  voice: {
    name: "Aria",
    role: "Voice",
    color: "#84ceda",
    task: "Better conversations start here",
    story: {
      time: "8:45 AM",
      first:
        "Alex from Northstar missed yesterday's demo call and hasn't rescheduled.",
      second:
        "I can call now and offer Thursday or Friday afternoon. Want me to go ahead?",
      action: "Call Alex",
      done: "Called Alex. Thursday at 3:00 PM is booked, and the invite is on your calendar.",
    },
  },
};

export const agentOrder: AgentKey[] = [
  "research",
  "sales",
  "marketing",
  "email",
  "text",
  "voice",
];

export const crew = agentOrder.map((key) => ({ key, ...agentCatalog[key] }));
