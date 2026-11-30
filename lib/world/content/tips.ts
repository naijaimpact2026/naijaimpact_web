/*
 * "How to do this" tips per mission key — practical steps shown on the
 * mission page (and returned by the API as MissionView.tips). Keep each to
 * 2–3 short, concrete lines. Edited alongside the content files.
 */
export const MISSION_TIPS: Record<string, string[]> = {
    'e-w3-d4': ['Give each tester a task and stay quiet while they try.', 'Record what they do, where they get stuck and what they finish. No names.'],
    'e-w7-show': ['Record a short demo of prototype v1.', 'Plan next week’s test: who, which tasks and what success looks like.'],
    'e-w6-show': ['Show your updated canvas.', 'List the registrations, honest-claims rules and data steps you will follow before selling.'],
    'e-w6-do': ['Check official websites only: CAC, NAFDAC, your state government, the NDPC.', 'Screenshot what applies to your product.'],
    'e-w5-show': ['Work out your price, cost per unit and the sales you need each month to cover costs.', 'Mark the numbers you have not tested yet.'],
    'e-w3-d6': ['Fill all nine boxes in pencil: everything is a guess until tested.', 'Show it to a customer and to someone who runs a business.'],
    'e-w3-show': ['List who solves the problem today: businesses, informal options and doing nothing.', 'Compare price, quality and convenience, then say where you are different.'],
    'e-w2-d6': ['Sketch two different solutions to the same problem.', 'Show both to five people who have the problem and note which they choose and why.'],
    'c-w8-show': ['Record a 2-minute walkthrough from brief to delivery.', 'Link your profile pack: CV, profile and video introduction.'],
    'c-w8-do': ['Finish the project and hand it over.', 'Upload photos, the file or a link, and say what the person said.'],
    'c-w7-show': ['Show tasks, owners, dates and budget.', 'Name your biggest risk and your back-up plan.'],
    'c-w7-do': ['Choose a project you can finish next week, ideally with your squad.', 'Write the goal, audience, deliverable, deadline, budget and who does what on one page.'],
    'c-w5-show': ['Use the pattern: subject, greeting, clear answer, the trade-off, next step, sign-off.', 'Stay calm and never promise what you cannot deliver.'],
    'c-w3-d4': ['Record on your phone in a quiet, bright spot. Keep it to 60 seconds.', 'Say who you are, what you are good at and what you are looking for.'],
    'c-w4-do': ['Pick a small real task and solve it with Google Docs, Sheets, Forms or Canva.', 'Share it view-only and say who it helped.'],
    'c-w3-show': ['Use any AI assistant for one real task, then fact-check and edit the result.', 'Show both versions and explain what you changed and why. Never paste personal data into AI tools.'],
    'c-w3-do': ['Use Google Sheets or Excel. List money in and money out, then total each with =SUM().', 'Screenshot it with the formulas visible if you can.'],
    // ─── Career · Week 1 ─────────────────────────────────────────────────────
    'c-w1-d1': ['Answer with your first instinct; there are no wrong answers.', 'Your answers build your Skill Compass, which points you to careers worth exploring.'],
    'c-w1-d6': ['Ask a relative, lecturer or neighbour whose job interests you. Ask first if they are happy to chat.', 'Ask what a normal day looks like, what skills matter most and how they got in.', 'Write notes on paper, snap a photo, and leave out their name and number.'],
    'c-w1-d7': ['Draw or make a slide of your career map: three careers you looked at this week.', 'Pick one to explore next and say why, using what you learned (your Skill Compass, the professional you spoke to).'],
    // ─── Career · Week 2 ─────────────────────────────────────────────────────
    'c-w2-d1': ['Ask yourself: could a computer do this task step by step? If yes, it is changing fast.', 'Skills built on people, judgement and creativity stay valuable.'],
    'c-w2-d6': ['Search your chosen cluster on Hubnovo Jobs, LinkedIn, Jobberman or a company careers page.', 'Screenshot three adverts and highlight the skills each one asks for.', 'The skill that shows up most is a good one to build next.'],
    'c-w2-d7': ['Write one SMART goal: specific, measurable, achievable, relevant, with a date.', 'Break it into weekly steps on one page and add your reflection.'],
    // ─── Career · Week 3 ─────────────────────────────────────────────────────
    'c-w3-play': ['Think like a recruiter who has 30 seconds per CV.', 'Specific results beat adjectives every time.'],
    'c-w3-d3': ['One page: profile, education, experience (projects and volunteering count), skills.', 'Use action words and numbers. Leave out BVN, home address and religion. Export as PDF.'],
    'c-w3-d7': ['Write a short, honest bio: who you are, what you are good at, what you are working towards.', 'Share a portfolio or LinkedIn link (a Google Drive folder works).'],
    // ─── Career · Week 4 ─────────────────────────────────────────────────────
    'c-w4-d2': ['Choose what a trusted professional would do: honest, early and calm.'],
    'c-w4-d6': ['Record on your phone in a quiet, bright spot. Two minutes or less.', 'Say who you are, the path you have chosen and the impact you want to make.'],
    'c-w4-d7': ['Put your Stage 1 work in one view-only folder: career map, 90-day plan, AI task, budget sheet and digital task.', 'Explain what changed for you with one real example.'],
    // ─── Enterprise · Week 1 ─────────────────────────────────────────────────
    'e-w1-play': ['A real problem names who has it and what hurts.', 'An idea that starts with a technology or a product, not a person, is usually looking for a problem.'],
    'e-w1-d6': ['Stand somewhere busy for 20 minutes: a queue, a market, a bus park.', 'Photograph the problem, not people’s faces, and say who it affects and how often.'],
    'e-w1-d7': ['Record a 90-second pitch: the problem, who has it and why it matters.', 'Attach your photo or notes from Wednesday as proof if you have them.'],
    // ─── Enterprise · Week 2 ─────────────────────────────────────────────────
    'e-w2-d5': ['This is practice with simulated buyers; it does not count as real validation.', 'Look for the choice that tests and learns, not the one that guesses.'],
    'e-w2-d3': ['Talk to three people who could buy from you. Ask about their problem, not your idea.', 'Good questions: “When did this last happen?” and “What do you do about it today?”', 'Photograph your notes without names or numbers.'],
    'e-w2-d7': ['Write one sentence: who has the problem, what happens, how often and what it costs them.', 'Attach a summary of your interview notes without names.'],
    // ─── Enterprise · Week 3 ─────────────────────────────────────────────────
    'e-w3-play': ['Cheap and fast beats perfect.', 'Watch what people do; it tells you more than what they say.'],
    'e-w3-d3': ['A paper sketch, a Canva mock-up or a short video demo all count.', 'Let one person try it without help and note where they get stuck.'],
    'e-w3-d7': ['Demo your prototype in a short video.', 'Share what your user tests showed and the big change you made because of them.'],
    // ─── Enterprise · Week 4 ─────────────────────────────────────────────────
    'e-w4-d2': ['Make the choices an honest, responsible founder would make.'],
    'e-w4-d3': ['Run a cheap demand test, e.g. a WhatsApp waitlist, a Google Form or pre-orders.', 'Report real numbers only: how many you reached and how many signed up.'],
    'e-w4-d7': ['Keep the report to 1–3 pages: problem, interviews, two ideas tested, demand test, decision.', 'Say clearly whether you persevere or pivot, and why.'],
}
