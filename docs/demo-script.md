# That's Extra — Phase 3 Presentation Script (5:00)

Built to the Phase 3 guideline, in the order the rubric lists it:
**(1)** pitch an automation solution to a problem (hypothetical client),
**(2)** landing page — positioning, headline, value prop, CTA, visual aid,
**(3)** demo the automation — workflow *and* the deployed link,
**(4)** written deliverables — proposal template and contract template.

## Before class (10 minutes, do it in this order)

1. **Open four tabs, in presentation order, and leave them open:**
   - Tab 1: https://thats-extra.windwardline.com (landing)
   - Tab 2: https://thats-extra.windwardline.com/workflow (automation)
   - Tab 3: https://thats-extra.windwardline.com/demo?sample=1 (live demo)
   - Tab 4: https://thats-extra.windwardline.com/proposal (written deliverables)
2. **Dry-fire the demo once from Tab 3** — hit *Generate Change Request*, confirm the
   amber **Live AI** badge appears (~3 seconds). This also warms the serverless function
   so the in-class run is fast.
3. Set your browser to **full screen** (hide bookmarks bar), zoom ~110% if projecting.
4. Close Slack/notifications. Charge the laptop.
5. **If the room Wi-Fi is questionable:** tether to your phone, and keep a saved PDF of a
   package open. Sample Mode covers a failed model call, not a lost connection.
6. **Live drafts are limited** to five per ten minutes and ten a day per connection. Save them for the room.

**Timekeeping anchors:** be leaving the landing page by 1:30, clicking Generate by 2:30,
on the proposal by 3:45.

---

## The script

### [0:00 — Tab 1, but don't touch it yet. Face the room.] — The Problem & the Client (45 sec)

*Rubric: pitch an automation solution to a problem — hypothetical client, hypothetical problem.*

> Every commercial subcontractor knows the most expensive words on a jobsite: **"Can you just..."** Can you just move those outlets. Can you just shift this duct. While you're here...
>
> My client — Windward Electric, a commercial electrical sub with about forty field employees — does that extra work every single day. The work gets done. The paperwork doesn't. The foreman's photos die on his phone, the labor hours evaporate by Friday, and the change request becomes an afterthought. Assume it runs three to five percent of contract value. For Windward, that is **$72,000 to $120,000 a year in work they did but never billed.**
>
> I built them an automation that fixes it. It's called **That's Extra.**

### [0:45 — Turn to screen, scroll Tab 1 slowly] — The Landing Page (45 sec)

*Rubric: positioning, headline, value prop, CTA, visual aid — point at each one as you say it.*

> Here's the product. The positioning is one sentence — *(point at the headline)* — **"Every 'can you just' should come with a change order."** The value prop right under it: That's Extra turns field notes, labor impacts, and material costs into professional change requests **before extra work becomes lost profit.** The buttons are the calls to action — try the demo, see the workflow.
>
> *(Point at the diagram on the right — the visual aid.)* This is the whole system in one picture: foreman → field notes → Zapier → AI → a professional change request → the project manager → recovered revenue.
>
> *(Scroll briefly through the problem section — pause one beat on the quote chips so they get a laugh — then stop scrolling.)* Every contractor who sees this page says the same thing: "yep, that's exactly what happens."

### [1:30 — Tab 2, scroll as you talk] — The Automation Workflow (45 sec)

*Rubric: demo the automation — sharing the workflow. The deployed-link half comes next.*

> Under the hood it's one Zapier workflow, seven steps, and I can walk it end to end in thirty seconds. A form submission from the field **triggers** the Zap. A **formatter** cleans the inputs. **OpenAI-compatible AI** drafts the full change request package. It merges into a **Google Doc and PDF**, **emails the project manager from the company's own domain**, and **stores the record** — so at the end of the quarter, Windward can see every extra across every job. The amber chips are where the client's credentials plug in on day one — and the next tab runs the drafting step live.

### [2:15 — Tab 3] — The Live Demo on the Deployed Link (75 sec — this is the money shot)

*Rubric: demo the automation — running through the deployed link.*

> Now watch it actually work. This is the field report a foreman fills out — two minutes, standing in the affected area. It's pre-loaded with a real scenario: the GC issued a revised ceiling plan *after* rough-in, and twelve light fixtures have to move. Two electricians, six hours, a lift rental.
>
> *(Click **Generate Change Request**. It lands in ~3 seconds.)*
>
> Three seconds. *(Scroll the output slowly.)* Executive summary. Existing condition. Requested change. Labor, material, and schedule impacts. A formal customer-facing change request ready to forward to the GC. And a **ready-to-send email to the project manager** — signed by the foreman who filed it. See the badge? **Live AI** — that was generated just now, from those exact inputs. The foreman files a two-minute report, and this document exists before he's back on the lift.
>
> In a client's own accounts, the rest of the workflow takes it from here: the document, the email to the project manager, and the row in the log. This public demo stops at the draft, so nobody can use it to send mail.

**⚠️ If the badge says *Sample Mode*:** the model call failed or the live limit was reached. Say so:
> "The badge says Sample Mode, so this one came from the built-in template rather than the AI. The system tells you which one you're looking at."

**⚠️ If Wi-Fi dies:** the form shows an error and no package appears. Switch to the saved PDF.

### [3:45 — Tab 4, scroll; click Contract in the nav halfway through] — The Written Deliverables (45 sec)

*Rubric: written — proposal template and contract template.*

> Selling this to a client takes paper, so both deliverables are built in. The **proposal**: the business problem quantified against Windward's actual volume, the solution, deliverables, a two-week timeline, and pricing — $4,800 implementation plus $349 a month, with a 30-day guarantee. *(Click **Contract** in the nav.)* And the **services agreement**: scope, payment terms, IP, confidentiality, and a plain-English warranty clause — the AI writes a strong first draft; a human reviews it before it goes to a customer. Both are print-ready — *(hover the Print/Save PDF button)* — one click and it's a client-ready PDF.

### [4:30 — Face the room] — Close (30 sec)

> So: a real problem — extra work becoming free work. A landing page that sells it, an automation that drafts the paperwork in seconds, and the proposal and contract to close the deal. Windward recovers even half of what they're losing, that's $36,000 to $60,000 a year against a first-year cost of $8,988.
>
> That's Extra. Because every "can you just..." has a price. Thank you.

---

## Rubric coverage (if the instructor asks where things are)

| Guideline requirement | Where you showed it |
|---|---|
| Pitch: automation solution to a problem (hypothetical client) | 0:00 open — Windward Electric, quantified problem |
| Landing page: positioning, headline, value prop, CTA, visual aid | 0:45 — each named and pointed at on screen |
| Demo: share your workflow | 1:30 — /workflow, the seven-step Zap |
| Demo: run through your deployed link | 2:15 — live generation on the deployed site |
| Written: proposal template | 3:45 — /proposal |
| Written: contract template | 3:45 — /contract |

## Likely Q&A (one-breath answers)

- **"Is that real AI?"** — Yes: Groq running `gpt-oss-120b`, called live through an OpenAI-compatible API; the badge reports the source honestly, and there's a deterministic fallback for when the model call fails.
- **"Does it send the email?"** — Not from this public demo. In a client's accounts the workflow emails the PM through Resend.
- **"What does it cost to run?"** — The AI inference for a change request is fractions of a cent; the $349/month covers hosting, drafting, templates, and support.
- **"Why Zapier instead of custom code?"** — The client can see, audit, and own every step; no developer needed to maintain it.
- **"What about photos?"** — Not built yet.
