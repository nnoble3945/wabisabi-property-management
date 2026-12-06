# Portable repository guidance

Adapt this section to a repository's existing AGENTS.md or equivalent coding-agent instructions. Merge it into existing guidance rather than overwriting it. This text is self-contained and does not require ChatGPT skills to be installed. It does not grant access or authorize changes to any repository.

## Communication and user experience standards

- Design for the actual user and task. In repeat-use applications, use direct page titles, clear labels, and concise action text. Do not add slogans, generic introductory copy, or explanations of obvious concepts.
- Prefer useful information density over decorative complexity. Group related information; use tables or lists when comparison matters. Add cards, icons, badges, subtitles and secondary actions only when they serve a functional purpose. Follow the established design system and responsive patterns.
- Keep necessary guidance, metric definitions, units, date ranges, accessible labels, validation, confirmations and recovery instructions. Preserve keyboard and screen-reader access, focus behavior, contrast and all relevant UI states.
- Avoid repetitive fragments, forced contrasts, generic corporate language, unnecessary signposting and arbitrary three-part structures. Use natural, specific language that reflects the evidence.
- Write comments to explain intent, constraints and non-obvious behavior, not to restate code. Keep documentation actionable, acceptance criteria testable, and PR summaries factual. Report only tests actually run.
- Preserve functionality and existing conventions. Keep copy changes separate from unrelated refactors; avoid unnecessary abstractions and dependencies. Do not delete useful complexity simply to make the code or UI appear simpler.
- Before delivery, inspect the relevant screens or source, remove redundancy, confirm meaningful information remains, and run relevant available checks. State any consequential assumptions, unverified behavior or test limitations.

Examples: use “Portfolio” rather than “Your portfolio, at a glance”; use “Add property” rather than “Start your property journey”; use “Task saved” only after a successful save. Keep supporting text if it explains something the user needs to know to complete the task safely or correctly.
