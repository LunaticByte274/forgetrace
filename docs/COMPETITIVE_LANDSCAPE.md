# ForgeTrace Competitive Landscape (`COMPETITIVE_LANDSCAPE.md`)

*Research grounded in publicly documented product capabilities as of 2026.*

| Platform | Target Customers | Core Capabilities | Strengths | Weaknesses / Gaps vs. ForgeTrace Hypothesis |
| :--- | :--- | :--- | :--- | :--- |
| **Siemens Industrial Copilot** (with Senseye Predictive Maintenance) | Mid-to-large manufacturers on the Siemens TIA Portal / Azure stack | Generative AI for TIA Portal PLC code generation; Maintenance Copilot integrated with Senseye predictive maintenance and Work Order manuals/history | Deep native Siemens TIA Portal integration; backed by Senseye telemetry; documented pilots in reactive maintenance workflows | Heavily optimized for the Siemens ecosystem; less suited as a lightweight, cross-vendor engineering memory for small/mid system integrators running Mitsubishi + Keyence + Cognex + Epson |
| **Copia Automation** | Controls engineering teams & industrial DevOps organizations | Git-native version control for PLC code (Siemens, Rockwell, Omron, Codesys); graphical Ladder/FBD diffs; DeviceLink automated controller backups | Best-in-class branching, merging, and visual PLC logic diffs for multi-engineer controls teams | Focused on PLC project source files rather than unified cross-system machine passports, troubleshooting memory, and multi-document engineering Q&A |
| **Octoplant (AUVESY-MDT)** | Plant maintenance & OT resilience teams across heterogeneous factories | Centralized approved-version repository; check-in/check-out; automated backup & drift detection across 180+ device types (PLCs, robots, CNCs, drives, network gear) | Broadest multi-vendor device backup coverage and on-prem disaster recovery compliance | Built around file backup and drift auditing rather than conversational evidence-grounded troubleshooting or permanent root-cause memory |
| **Traditional CMMS (UpKeep, MaintainX, Fiix)** | Maintenance technicians & reliability managers | Work orders, PM schedules, spare parts inventory, asset lists | Strong maintenance execution workflows | Weak understanding of PLC tags, I/O maps, vision triggers, electrical schematics, and revision-level engineering changes |

## ForgeTrace Positioning Hypothesis (To Validate with 3 Pilot Integrators)

**Cross-vendor machine knowledge + structured engineering relationships (PLC <-> Vision <-> Robot <-> I/O) + permanent verified operational memory + evidence-grounded troubleshooting.**

ForgeTrace does not attempt to replace TIA Portal, GX Works, Copia, or Octoplant. It provides the **cross-vendor machine intelligence and memory layer** that connects what was built, what changed, what documentation says, and what actually fixed past failures.
