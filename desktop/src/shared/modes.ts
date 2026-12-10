/** "/learn …": the user is teaching the agent a task (Teach a task). */
export const isTeach = (text: string) => /^\s*\/learn\b/i.test(text);

/** Added to the system prompt while "Work until done" is on. */
export const UNTIL_DONE_RULE = `

Work until done is ON for this message. Keep going until the whole task is finished and checked, without stopping halfway:
- Break the task into steps and do every one of them in this reply.
- Don't stop to ask questions you can answer yourself: make a sensible choice, note it, and continue.
- Check your result (open, run or re-read what you made), fix any problem you find, and only then reply.
- Ask the user only when you are truly blocked (a sign-in, a payment, a permission or something only they know).
- End with what was done, where the result is, and anything left for the user to check.`;

/** Added to the system prompt when the user's message starts with /learn. */
export const TEACH_RULE = `

The user is teaching you a task with /learn, so you can do it again later when they ask.
- If they only typed /learn (or barely said anything), ask which task they want to teach and to describe the steps, the inputs, and what a good result looks like. Don't save anything yet.
- If they described the task, restate it briefly as a named procedure: when to use it, the inputs, numbered steps, tools or apps used, and the output. Ask about anything unclear.
- Once it is clear, save it as one line on its own, exactly in this form (one line, steps separated by "; "):
REMEMBER: Task "<short name>": <when to use it>. Steps: 1) …; 2) …; 3) …. Output: <what to deliver>.
- Then tell the user it is learned and how to ask for it next time (for example: "do <short name> for …").`;
