/*
 * Copyright (c) 2026 Giulio Stefanica. All rights reserved.
 * https://www.linkedin.com/in/giuliostefanica/
 *
 * This content is original work by Giulio Stefanica.
 * Unauthorized copying, redistribution, or reproduction of this
 * material in any form is strictly prohibited without written
 * permission from the author.
 */
// PL-900 Study Guide Taxonomy
// Maps 1:1 to the official Microsoft PL-900 study guide, skills measured as of July 24, 2026 (37 bullets).
// Bullet slugs are the bullet codes ("2.1.3"); skill 0 / section 0X holds questions outside the skills measured.
const STUDY_GUIDE = [
  {
    "skill": 1,
    "title": "Describe the business value of Microsoft Power Platform",
    "weight": "5-10%",
    "color": "blue",
    "sections": [
      {
        "code": "1A",
        "title": "Describe the business value of Microsoft Power Platform services",
        "bullets": [
          {
            "slug": "1.1.1",
            "label": "1.1.1 Describe the value of Microsoft Power Apps to build applications"
          },
          {
            "slug": "1.1.2",
            "label": "1.1.2 Describe the value of Microsoft Power Automate to automate processes"
          },
          {
            "slug": "1.1.3",
            "label": "1.1.3 Describe the value of Microsoft Dataverse to organize business data"
          },
          {
            "slug": "1.1.4",
            "label": "1.1.4 Describe the value of connectors to integrate services and data for apps and flows"
          },
          {
            "slug": "1.1.5",
            "label": "1.1.5 Describe the value of Microsoft Power Pages to build websites"
          },
          {
            "slug": "1.1.6",
            "label": "1.1.6 Describe the value of generative AI features in Microsoft Power Platform"
          },
          {
            "slug": "1.1.7",
            "label": "1.1.7 Describe the value of Copilot Studio to create agents"
          }
        ]
      }
    ]
  },
  {
    "skill": 2,
    "title": "Manage the Microsoft Power Platform environment",
    "weight": "20-25%",
    "color": "green",
    "sections": [
      {
        "code": "2A",
        "title": "Describe Microsoft Dataverse",
        "bullets": [
          {
            "slug": "2.1.1",
            "label": "2.1.1 Describe differences between traditional databases and Dataverse"
          },
          {
            "slug": "2.1.2",
            "label": "2.1.2 Describe tables, columns, and relationships"
          },
          {
            "slug": "2.1.3",
            "label": "2.1.3 Describe table forms and views"
          },
          {
            "slug": "2.1.4",
            "label": "2.1.4 Describe the options for business logic in Dataverse, including Power Fx"
          },
          {
            "slug": "2.1.5",
            "label": "2.1.5 Describe how to use AI to create and edit tables, columns, and relationships"
          }
        ]
      },
      {
        "code": "2B",
        "title": "Describe Microsoft Power Platform administration and governance",
        "bullets": [
          {
            "slug": "2.2.1",
            "label": "2.2.1 Describe environments"
          },
          {
            "slug": "2.2.2",
            "label": "2.2.2 Describe the Microsoft Power Platform security model"
          },
          {
            "slug": "2.2.3",
            "label": "2.2.3 Describe how Microsoft Power Platform supports data privacy and accessibility guidelines"
          },
          {
            "slug": "2.2.4",
            "label": "2.2.4 Describe the monitoring and analytics capabilities of the Microsoft Power Platform"
          },
          {
            "slug": "2.2.5",
            "label": "2.2.5 Describe application lifecycle management (ALM) with Microsoft Power Platform pipelines"
          }
        ]
      }
    ]
  },
  {
    "skill": 3,
    "title": "Demonstrate the capabilities of Power Apps",
    "weight": "20-25%",
    "color": "amber",
    "sections": [
      {
        "code": "3A",
        "title": "Describe Power Apps capabilities and use cases",
        "bullets": [
          {
            "slug": "3.1.1",
            "label": "3.1.1 Describe use cases for and capabilities of canvas apps"
          },
          {
            "slug": "3.1.2",
            "label": "3.1.2 Describe use cases for and capabilities of model-driven apps"
          },
          {
            "slug": "3.1.3",
            "label": "3.1.3 Describe use cases for and capabilities of Plan designer"
          },
          {
            "slug": "3.1.4",
            "label": "3.1.4 Describe use cases for and capabilities of code apps"
          }
        ]
      },
      {
        "code": "3B",
        "title": "Describe how to build basic apps by using Power Apps",
        "bullets": [
          {
            "slug": "3.2.1",
            "label": "3.2.1 Describe how to use AI to create a canvas app"
          },
          {
            "slug": "3.2.2",
            "label": "3.2.2 Describe how to use AI to create a model-driven app"
          },
          {
            "slug": "3.2.3",
            "label": "3.2.3 Describe creating AI-powered apps by using the vibe experience"
          }
        ]
      }
    ]
  },
  {
    "skill": 4,
    "title": "Demonstrate the capabilities of Power Automate",
    "weight": "20-25%",
    "color": "rose",
    "sections": [
      {
        "code": "4A",
        "title": "Describe Power Automate use cases and capabilities",
        "bullets": [
          {
            "slug": "4.1.1",
            "label": "4.1.1 Describe use cases for cloud and desktop flows"
          },
          {
            "slug": "4.1.2",
            "label": "4.1.2 Describe Power Automate use cases for approvals, Microsoft Teams, Outlook, SharePoint, Forms, and document automation"
          }
        ]
      },
      {
        "code": "4B",
        "title": "Describe how to build basic flows by using Power Automate",
        "bullets": [
          {
            "slug": "4.2.1",
            "label": "4.2.1 Describe connector triggers and actions for cloud flows"
          },
          {
            "slug": "4.2.2",
            "label": "4.2.2 Describe how to use AI to create and modify cloud flows"
          },
          {
            "slug": "4.2.3",
            "label": "4.2.3 Describe how to use AI to create and modify desktop flows"
          }
        ]
      }
    ]
  },
  {
    "skill": 5,
    "title": "Describe features and capabilities of agents in Microsoft Copilot Studio",
    "weight": "20-25%",
    "color": "teal",
    "sections": [
      {
        "code": "5A",
        "title": "Describe how to build agents in Copilot Studio",
        "bullets": [
          {
            "slug": "5.1.1",
            "label": "5.1.1 Describe use cases for agents"
          },
          {
            "slug": "5.1.2",
            "label": "5.1.2 Describe how to build agent conversation paths by using topics"
          },
          {
            "slug": "5.1.3",
            "label": "5.1.3 Describe how to use knowledge sources in agents"
          },
          {
            "slug": "5.1.4",
            "label": "5.1.4 Describe how tools, including MCP servers and agent flows, are used in agents"
          },
          {
            "slug": "5.1.5",
            "label": "5.1.5 Describe how to publish agents by using channels"
          }
        ]
      },
      {
        "code": "5B",
        "title": "Describe how to manage agents in Copilot Studio",
        "bullets": [
          {
            "slug": "5.2.1",
            "label": "5.2.1 Describe use cases and capabilities for Microsoft Agent 365"
          },
          {
            "slug": "5.2.2",
            "label": "5.2.2 Describe how to monitor Copilot Studio agent usage and adoption"
          },
          {
            "slug": "5.2.3",
            "label": "5.2.3 Describe agent evaluations"
          }
        ]
      }
    ]
  },
  {
    "skill": 0,
    "title": "Off the outline",
    "weight": "not measured",
    "color": "violet",
    "sections": [
      {
        "code": "0X",
        "title": "Topics outside the skills measured",
        "bullets": [
          {
            "slug": "power-pages",
            "label": "Power Pages beyond its business value (site security, design studio, pages, components, themes)"
          },
          {
            "slug": "app-build-details",
            "label": "Hands-on app building details from the old outline (canvas controls and formulas, containers, sharing steps)"
          },
          {
            "slug": "power-bi",
            "label": "Power BI (removed from PL-900 in June 2025)"
          },
          {
            "slug": "ai-builder",
            "label": "AI Builder prebuilt and custom models (removed from PL-900 in June 2025)"
          },
          {
            "slug": "other",
            "label": "Other topics (Process Mining, Microsoft 365 and Teams extensibility, licensing, legacy names)"
          }
        ]
      }
    ]
  }
];
