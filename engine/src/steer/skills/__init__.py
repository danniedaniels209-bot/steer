"""Skills: reusable instruction packs the person (or STEER, with the person's approval) creates, and STEER uses.

A skill has a short name (used as a slash command, e.g. /weekly-report), a one-line description (so STEER knows when
it fits), and instructions (how to do the job). STEER sees the names and descriptions of enabled skills in every run
and loads a skill's full instructions with skill_use when one fits, or when the person types /<name> or /skill <name>.
Creating or changing a skill always goes through approval, because skills change how STEER behaves later.
"""
