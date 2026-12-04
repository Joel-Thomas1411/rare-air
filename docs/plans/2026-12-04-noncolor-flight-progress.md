# Flight progress without color dependence

The December 3 competitor comparison identified a color-vision preference. RARE already names tiers in reveals and reports, but its five HUD slots are empty colored rectangles, and history uses the same arrow for every correct tier. Common/uncommon even share a color. This is a concrete comprehension gap.

Options: a new colorblind toggle would add eleven-language settings and persistent preference plumbing; numerical tier ranks would risk confusion with stage/points; always-visible distinct shapes plus localized accessible labels remove color dependence without a new setting. Choose the latter under the existing daily free-feature authorization.

Use a dash for no lift, circle for Common, triangle for Uncommon, diamond for Rare and four-point star for Exceptional. The same symbols appear in HUD, reveal medal, route tray and history. Pending slots retain a blank outline; the current slot also has an inset outline and aria-current=step. Completed HUD slots expose existing localized stage/tier/meters text, no new editorial strings or answer keys. History glyphs expose tier labels; tray glyphs stay decorative because their parent already names tier and points.

Keep the illustrated teal/cream/coral aesthetic and existing large homepage actions. Increase HUD slots modestly to16×19desktop/14×17phone, use dark teal glyphs on opaque light backgrounds. No new backend, storage, collection, paywall, scoring, clock or fixed daily schedule changes. Use Cloudflare static assets and the shared native entry.

Acceptance: real app regression covers all five tiers and active/upcoming slots, distinct glyphs without color, stage/tier/points accessible labels, no stale aria-current after reveal, unchanged server deadline and score totals. Build all eleven locales. Inspect actual phone320px/ArabicRTL and desktop; contrast dark glyphs against each background. Web deploy only after local/API checks and visual acceptance. Maintain increasing native1.0.10/build13 as next candidate; preserve uploaded12 and do not claim device acceptance, signing or submission without actual verification.
