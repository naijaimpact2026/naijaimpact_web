import { CONSENT, HONEST, NO_PII, area, file, form, line, video, type SeedMission } from './types'

/*
 * Enterprise Development pathway — Stage 1 "Discover" (weeks 1–4), PM blueprint
 * ("Hubnovo Competition: Step-by-Step Format", 30 Nov 2026):
 *   Module 1 Opportunity Hunt & Problem Discovery (wk 1–2): interview users,
 *     find an unmet need. Unlock: problem statement and interview notes.
 *   Module 2 Market Validation & Competition (wk 3–4): test two ideas and
 *     validate one with real feedback. Unlock: validation report, pivot decision.
 * Three quests a week: Play (Mon, game + micro-lesson, skills), Do (Wed, one
 * real-world task, evidence), Show (Sun, judged, mandatory, applied work, ends
 * with a reflection). Simulations are labelled as practice and never count as
 * real validation. DRAFT for the curriculum lead to edit in admin.
 */

export const ENTERPRISE_STAGE1: SeedMission[] = [
    // ─── Week 1 — Module 1: spot problems ────────────────────────────────────
    {
        key: 'e-w1-play', pathway: 'enterprise', week: 1, day: 1, kind: 'sort', bucket: 'skills', reviewMode: 'auto', estMinutes: 8, xp: 100, tokens: 10,
        title: 'Problem Hunt: real problem or just an idea?',
        lesson: { title: 'Start with a problem, not an idea', minutes: 10, body: `Most new businesses fail because nobody needed what they built. Strong founders start with a real problem: a specific group of people with a pain that happens often and costs them time, money or stress.

A good problem statement names:

- who has it (“traders at Mile 12 market”)
- what happens (“tomatoes spoil before they sell”)
- how often and how much it hurts (“about a fifth of stock every week”)

Ideas that start from a technology (“an app with AI and blockchain”) are usually solutions looking for a problem. Find the pain first; the solution comes later.` },
        story: 'Great businesses start with a real problem, not a cool idea. Sort what you hear around the Enterprise Hub.',
        config: {
            prompt: 'Drag each one into the right group.',
            bins: [{ id: 'problem', label: 'A real problem (who + what hurts)' }, { id: 'idea', label: 'An idea looking for a problem' }],
            items: [
                { id: 'i1', label: 'Market traders lose stock every week as tomatoes spoil in the heat' },
                { id: 'i2', label: 'Build an app that uses AI and blockchain' },
                { id: 'i3', label: 'Students queue two hours to print assignments before deadlines' },
                { id: 'i4', label: 'Start a drone company because drones are cool' },
                { id: 'i5', label: 'Mothers travel 40 minutes to buy baby formula' },
                { id: 'i6', label: 'Make a social network, but better' },
                { id: 'i7', label: 'Small shops lose sales because they only take cash' },
                { id: 'i8', label: 'Sell smart watches since everyone likes gadgets' },
                { id: 'i9', label: 'Okada riders waste hours when the filling station runs dry' },
                { id: 'i10', label: 'Launch an NFT collection for my street' },
            ],
        },
        answerKey: { correct: { i1: 'problem', i2: 'idea', i3: 'problem', i4: 'idea', i5: 'problem', i6: 'idea', i7: 'problem', i8: 'idea', i9: 'problem', i10: 'idea' } },
    },
    {
        key: 'e-w1-d6', pathway: 'enterprise', week: 1, day: 3, kind: 'evidence', bucket: 'evidence', reviewMode: 'ai', rubricKey: 'evidence', estMinutes: 30, xp: 200, tokens: 20,
        title: 'Spot a real problem',
        story: 'Go and watch a busy place for 20 minutes: a queue, a market, a bus park. Snap a photo of a problem people face there (no faces) and tell us who it affects.',
        config: form([
            file('photo', 'A photo of the problem (no faces) or your notes', ['image', 'pdf'], { required: true }),
            line('who', 'The problem in one line: who it affects and how often'),
        ], { checklist: [NO_PII] }),
    },
    {
        key: 'e-w1-d7', pathway: 'enterprise', week: 1, day: 7, kind: 'boss', bucket: 'applied', reviewMode: 'human', rubricKey: 'boss', estMinutes: 25, xp: 500, tokens: 20, mandatory: true,
        title: 'Boss challenge: Problem Hunter',
        story: 'Pitch one problem and prove it matters, in 90 seconds.',
        badge: { key: 'problem-solver', label: 'Problem Solver' },
        config: form([
            video('pitch', '90-second pitch video', 90),
            area('problem', 'The problem: who has it, what happens, how often', 20, { maxWords: 120 }),
            file('proof', 'Optional: your proof it matters (photo, notes or survey summary)', ['image', 'pdf'], { required: false }),
            line('reflection', 'Reflection: what did you notice that you had never noticed before?'),
        ], { checklist: [HONEST, NO_PII] }),
    },

    // ─── Week 2 — Module 1: talk to users ────────────────────────────────────
    {
        key: 'e-w2-play', pathway: 'enterprise', week: 2, day: 1, kind: 'quiz', bucket: 'skills', reviewMode: 'auto', estMinutes: 8, xp: 100, tokens: 10,
        title: 'Interview like a detective',
        lesson: { title: 'Customer interviews that tell the truth', minutes: 12, body: `People are polite. If you ask “Do you like my idea?”, most will say yes. Good interviews ask about real life instead:

- Ask about the last time the problem happened: “When did this last happen? What did you do?”
- Ask what they use today and what it costs them.
- Ask for numbers: how often, how long, how much.
- Listen more than you talk, and do not pitch your idea during the interview.
- Write down their exact words. Never record names or phone numbers without consent.

After five interviews, look for the need you heard again and again. That is your unmet need.` },
        story: 'Before you talk to customers, practise spotting the questions that get honest answers.',
        config: {
            graded: true,
            questions: [
                { id: 'q1', prompt: 'Which question gets the most honest answer?', options: [{ id: 'a', label: 'Would you buy my app?' }, { id: 'b', label: 'When did you last have this problem, and what did you do?' }, { id: 'c', label: 'Don’t you think this is a great idea?' }] },
                { id: 'q2', prompt: 'During an interview you should mostly…', options: [{ id: 'a', label: 'Explain your idea in detail' }, { id: 'b', label: 'Listen and ask follow-up questions' }, { id: 'c', label: 'Argue when they disagree' }] },
                { id: 'q3', prompt: '“I would definitely pay for that” is…', options: [{ id: 'a', label: 'Weak evidence: a nice thing to say' }, { id: 'b', label: 'Proof of demand' }, { id: 'c', label: 'A guaranteed sale' }] },
                { id: 'q4', prompt: 'Best people to interview first are…', options: [{ id: 'a', label: 'Your close friends' }, { id: 'b', label: 'People who actually have the problem' }, { id: 'c', label: 'Anyone online' }] },
                { id: 'q5', prompt: 'What should you write down?', options: [{ id: 'a', label: 'Their name and phone number' }, { id: 'b', label: 'Their exact words about the problem' }, { id: 'c', label: 'Only the nice comments' }] },
                { id: 'q6', prompt: 'After five interviews, the unmet need is…', options: [{ id: 'a', label: 'The pain you heard again and again' }, { id: 'b', label: 'Whatever one person said loudest' }, { id: 'c', label: 'Your original idea' }] },
            ],
        },
        answerKey: { correct: { q1: 'b', q2: 'b', q3: 'a', q4: 'b', q5: 'b', q6: 'a' } },
    },
    {
        key: 'e-w2-d3', pathway: 'enterprise', week: 2, day: 3, kind: 'evidence', bucket: 'evidence', reviewMode: 'ai', rubricKey: 'evidence', estMinutes: 45, xp: 200, tokens: 20,
        title: 'Talk to three customers',
        story: 'Talk to three people who might buy from you. Ask about the problem, not your idea. Photograph your notes (no names).',
        config: form([
            file('notes', 'A photo or PDF of your interview notes', ['image', 'pdf'], { required: true }),
            line('heard', 'The need you heard more than once'),
        ], { checklist: [CONSENT, NO_PII] }),
    },
    {
        key: 'e-w2-d7', pathway: 'enterprise', week: 2, day: 7, kind: 'boss', bucket: 'applied', reviewMode: 'human', rubricKey: 'boss', estMinutes: 25, xp: 750, tokens: 30, mandatory: true,
        title: 'Boss challenge: Your problem statement',
        story: 'Turn your interviews into one clear problem statement: who has the problem, what happens, how often and what it costs them. Back it with your interview notes.',
        badge: { key: 'opportunity-hunter', label: 'Opportunity Hunter' },
        config: form([
            area('statement', 'Your problem statement (who, what, how often, what it costs)', 20, { maxWords: 120 }),
            file('notes', 'Your interview notes summary (photo or PDF, no names)', ['image', 'pdf'], { required: true }),
            line('reflection', 'Reflection: what did customers say that surprised you?'),
        ], { checklist: [HONEST, NO_PII] }),
    },

    // ─── Week 3 — Module 2: test two ideas ───────────────────────────────────
    {
        key: 'e-w2-d5', pathway: 'enterprise', week: 3, day: 1, kind: 'scenario', bucket: 'skills', reviewMode: 'auto', estMinutes: 15, xp: 100, tokens: 10,
        title: 'Price & value test (practice)',
        lesson: { title: 'Validating an idea', minutes: 12, body: `Validation means collecting evidence that real customers want your solution enough to act. Evidence has levels:

- Weak: compliments, “I would definitely buy it”, likes on a post.
- Medium: people giving time, such as joining a waitlist or a test.
- Strong: people giving money or a firm commitment, like a pre-order or a deposit.

Test two ideas side by side when you can. Show both to the same kind of customer, watch what they choose and ask what they use today. Note the evidence that goes against you too; it saves you from building the wrong thing.

This week’s game uses simulated buyers: practice only, not real validation.` },
        story: 'Practice simulation: you’re selling a ₦1,500 lunch pack near a campus. Simulated buyers react to your choices. (This is practice — it doesn’t count as real validation.)',
        config: {
            intro: 'Simulated buyers — practice only.',
            start: 'p1',
            nodes: [
                { id: 'p1', text: 'Students say ₦1,500 is too expensive, but they love the taste. What do you test next?', choices: [
                    { id: 'p1a', label: 'Test a smaller ₦1,000 pack and a ₦1,500 pack with a drink, and track which sells.', next: 'p2' },
                    { id: 'p1b', label: 'Drop the price to ₦500 for everyone.', next: 'p2' },
                    { id: 'p1c', label: 'Ignore it — they’ll pay eventually.', next: 'p2' },
                ] },
                { id: 'p2', text: 'Your ingredients cost ₦900 per pack. Which price keeps a healthy margin?', choices: [
                    { id: 'p2a', label: '₦1,300–₦1,500, with a value bundle', next: 'p3' },
                    { id: 'p2b', label: '₦950', next: 'p3' },
                    { id: 'p2c', label: '₦800 to win customers', next: 'p3' },
                ] },
                { id: 'p3', text: 'A buyer says “I’d definitely buy this” but never orders. How do you treat this feedback?', choices: [
                    { id: 'p3a', label: 'As weak evidence — real orders or pre-payments are stronger proof.' },
                    { id: 'p3b', label: 'As proof of demand.' },
                    { id: 'p3c', label: 'As a guaranteed sale.' },
                ] },
            ],
        },
        answerKey: { scores: { p1a: 100, p1b: 20, p1c: 0, p2a: 100, p2b: 30, p2c: 0, p3a: 100, p3b: 20, p3c: 0 } },
    },
    {
        key: 'e-w2-d6', pathway: 'enterprise', week: 3, day: 3, kind: 'evidence', bucket: 'evidence', reviewMode: 'ai', rubricKey: 'evidence', estMinutes: 45, xp: 200, tokens: 20,
        title: 'Test two ideas',
        story: 'Sketch two different ways to solve your problem. Show both to five people who have the problem and note which one they choose and why.',
        config: form([
            file('test', 'Your two ideas and the results (photo, screenshot or PDF)', ['image', 'pdf'], { required: true }),
            line('winner', 'Which idea won, and the reason people gave'),
        ], { checklist: [CONSENT, NO_PII, HONEST] }),
    },
    {
        key: 'e-w3-show', pathway: 'enterprise', week: 3, day: 7, kind: 'boss', bucket: 'applied', reviewMode: 'human', rubricKey: 'boss', estMinutes: 30, xp: 1000, tokens: 40, mandatory: true,
        title: 'Boss challenge: Competition map',
        story: 'Map who else solves this problem today (businesses, informal options, doing nothing) and show where your idea is different.',
        badge: { key: 'market-researcher', label: 'Market Researcher' },
        config: form([
            file('map', 'Your competition table or map (photo or PDF)', ['image', 'pdf'], { required: true }),
            area('edge', 'Why a customer would choose you instead', 15, { maxWords: 120 }),
            line('reflection', 'Reflection: which competitor taught you the most?'),
        ], { checklist: [HONEST] }),
    },

    // ─── Week 4 — Module 2: validate one ─────────────────────────────────────
    {
        key: 'e-w4-play', pathway: 'enterprise', week: 4, day: 1, kind: 'sort', bucket: 'skills', reviewMode: 'auto', estMinutes: 8, xp: 100, tokens: 10,
        title: 'Evidence lab: strong or weak?',
        lesson: { title: 'Pivot or persevere', minutes: 10, body: `After testing, founders make one of three calls:

- Persevere: the evidence is strong, keep going and test the next risk.
- Pivot: keep what you learned about the customer but change the solution, the customer group or the price.
- Stop: the problem is not painful enough to build a business on.

Base the call on strong evidence (money, commitments, repeat use), not on how much you like the idea. A pivot is not failure; it is the evidence doing its job.` },
        story: 'Sort what you might hear while validating: is it strong evidence of demand or weak evidence?',
        config: {
            prompt: 'Drag each one into the right group.',
            bins: [{ id: 'strong', label: 'Strong evidence' }, { id: 'weak', label: 'Weak evidence' }],
            items: [
                { id: 'i1', label: '12 people paid a ₦500 deposit' }, { id: 'i2', label: 'My friends said it’s a great idea' },
                { id: 'i3', label: '30 people joined the waitlist and 8 came back to ask when it launches' }, { id: 'i4', label: 'A post got 200 likes' },
                { id: 'i5', label: 'A shop agreed in writing to stock 20 units' }, { id: 'i6', label: 'Someone said “I would definitely buy it”' },
                { id: 'i7', label: '5 testers used the prototype again the next day without being asked' }, { id: 'i8', label: 'My mum loves it' },
            ],
        },
        answerKey: { correct: { i1: 'strong', i2: 'weak', i3: 'strong', i4: 'weak', i5: 'strong', i6: 'weak', i7: 'strong', i8: 'weak' } },
    },
    {
        key: 'e-w4-d3', pathway: 'enterprise', week: 4, day: 3, kind: 'evidence', bucket: 'evidence', reviewMode: 'ai', rubricKey: 'evidence', estMinutes: 45, xp: 200, tokens: 20,
        title: 'Run a demand test',
        story: 'Get real interest: a waitlist, pre-orders or a sign-up form. Never fake the numbers.',
        config: form([
            file('proof', 'A screenshot of your waitlist, form or orders', ['image', 'pdf'], { required: true }),
            line('result', 'How many people you reached and how many signed up'),
        ], { checklist: [HONEST, NO_PII] }),
    },
    {
        key: 'e-w4-d7', pathway: 'enterprise', week: 4, day: 7, kind: 'boss', bucket: 'applied', reviewMode: 'human', rubricKey: 'showcase', estMinutes: 30, xp: 1500, tokens: 60, mandatory: true,
        title: 'Stage 1 finale: Validation report',
        story: 'Bring your Stage 1 evidence together: the problem, what customers told you, the two ideas you tested, your demand test and your decision to persevere or pivot. Judges score it, and your Stage 1 certificate unlocks when you pass.',
        badge: { key: 'enterprise-stage1', label: 'Enterprise Stage 1 Complete' },
        config: form([
            file('report', 'Your validation report (PDF, 1–3 pages)', ['pdf'], { required: true }),
            area('decision', 'Your pivot-or-persevere decision and the evidence behind it', 25, { maxWords: 200 }),
            line('reflection', 'Reflection: what would you test first if you started again?'),
        ], { checklist: [HONEST, NO_PII] }),
    },
]
