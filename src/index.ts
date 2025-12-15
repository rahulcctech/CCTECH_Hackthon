#!/usr/bin/env node
/**
 * Jira MCP Server
 * 
 * A Model Context Protocol server that enables AI assistants to interact with Jira.
 * Supports operations like creating issues, searching, managing sprints, and more.
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { JiraClient, createJiraClientFromEnv } from './jira-client.js';

// ==================== TOOL SCHEMAS ====================

const GetIssueSchema = z.object({
  issueKey: z.string().describe('The issue key (e.g., PROJ-123) or issue ID'),
});

const SearchIssuesSchema = z.object({
  jql: z.string().describe('JQL query string to search for issues'),
  maxResults: z.number().optional().default(20).describe('Maximum number of results to return (default: 20)'),
});

const CreateIssueSchema = z.object({
  projectKey: z.string().describe('The project key (e.g., PROJ)'),
  summary: z.string().describe('The issue summary/title'),
  description: z.string().optional().describe('The issue description'),
  issueType: z.string().default('Task').describe('The issue type (e.g., Bug, Story, Task, Epic)'),
  priority: z.string().optional().describe('The priority (e.g., High, Medium, Low)'),
  labels: z.array(z.string()).optional().describe('Labels to add to the issue'),
});

const UpdateIssueSchema = z.object({
  issueKey: z.string().describe('The issue key (e.g., PROJ-123)'),
  summary: z.string().optional().describe('New summary/title'),
  description: z.string().optional().describe('New description'),
  priority: z.string().optional().describe('New priority'),
  labels: z.array(z.string()).optional().describe('New labels (replaces existing)'),
});

const TransitionIssueSchema = z.object({
  issueKey: z.string().describe('The issue key (e.g., PROJ-123)'),
  transitionName: z.string().describe('The name of the transition (e.g., "Done", "In Progress")'),
});

const AddCommentSchema = z.object({
  issueKey: z.string().describe('The issue key (e.g., PROJ-123)'),
  comment: z.string().describe('The comment text to add'),
});

const AssignIssueSchema = z.object({
  issueKey: z.string().describe('The issue key (e.g., PROJ-123)'),
  assignee: z.string().optional().describe('Account ID of the assignee, or empty to unassign'),
});

const GetSprintsSchema = z.object({
  boardId: z.number().describe('The board ID to get sprints from'),
});

const GetSprintIssuesSchema = z.object({
  sprintId: z.number().describe('The sprint ID to get issues from'),
});

const SearchUsersSchema = z.object({
  query: z.string().describe('Search query for finding users'),
});

const GetProjectSchema = z.object({
  projectKey: z.string().describe('The project key (e.g., PROJ)'),
});

// ==================== HELPER FUNCTIONS ====================

function formatIssue(issue: {
  key: string;
  fields: {
    summary: string;
    description?: string | null;
    status: { name: string };
    priority?: { name: string };
    assignee?: { displayName: string; emailAddress: string } | null;
    reporter?: { displayName: string; emailAddress: string };
    issuetype: { name: string };
    project: { key: string; name: string };
    created: string;
    updated: string;
    labels?: string[];
  };
}): string {
  const fields = issue.fields;
  let description = '';
  
  if (fields.description) {
    if (typeof fields.description === 'string') {
      description = fields.description;
    } else if (typeof fields.description === 'object') {
      // Handle Atlassian Document Format
      description = JSON.stringify(fields.description);
    }
  }

  return `
**${issue.key}**: ${fields.summary}

- **Status**: ${fields.status.name}
- **Type**: ${fields.issuetype.name}
- **Priority**: ${fields.priority?.name || 'None'}
- **Project**: ${fields.project.name} (${fields.project.key})
- **Assignee**: ${fields.assignee?.displayName || 'Unassigned'}
- **Reporter**: ${fields.reporter?.displayName || 'Unknown'}
- **Labels**: ${fields.labels?.join(', ') || 'None'}
- **Created**: ${fields.created}
- **Updated**: ${fields.updated}

**Description**:
${description || 'No description'}
`.trim();
}

// ==================== MAIN SERVER ====================

async function main() {
  let jiraClient: JiraClient;
  
  try {
    jiraClient = createJiraClientFromEnv();
  } catch (error) {
    console.error('Failed to initialize Jira client:', error);
    console.error('\nPlease ensure the following environment variables are set:');
    console.error('  - JIRA_BASE_URL: Your Jira instance URL (e.g., https://your-domain.atlassian.net)');
    console.error('  - JIRA_EMAIL: Your Atlassian account email');
    console.error('  - JIRA_API_TOKEN: Your Jira API token');
    process.exit(1);
  }

  const server = new Server(
    {
      name: 'jira-mcp-server',
      version: '1.0.0',
    },
    {
      capabilities: {
        tools: {},
        resources: {},
      },
    }
  );

  // ==================== RESOURCES ====================

  server.setRequestHandler(ListResourcesRequestSchema, async () => {
    return {
      resources: [
        {
          uri: 'jira://projects',
          name: 'All Jira Projects',
          description: 'List of all accessible Jira projects',
          mimeType: 'application/json',
        },
        {
          uri: 'jira://myself',
          name: 'Current User',
          description: 'Information about the authenticated user',
          mimeType: 'application/json',
        },
        {
          uri: 'jira://boards',
          name: 'All Boards',
          description: 'List of all Jira/Agile boards',
          mimeType: 'application/json',
        },
        {
          uri: 'jira://priorities',
          name: 'Issue Priorities',
          description: 'List of available issue priorities',
          mimeType: 'application/json',
        },
        {
          uri: 'jira://statuses',
          name: 'Issue Statuses',
          description: 'List of available issue statuses',
          mimeType: 'application/json',
        },
        {
          uri: 'jira://issuetypes',
          name: 'Issue Types',
          description: 'List of available issue types',
          mimeType: 'application/json',
        },
      ],
    };
  });

  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    const uri = request.params.uri;

    if (uri === 'jira://projects') {
      const projects = await jiraClient.getProjects();
      return {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(projects, null, 2),
          },
        ],
      };
    }

    if (uri === 'jira://myself') {
      const user = await jiraClient.getCurrentUser();
      return {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(user, null, 2),
          },
        ],
      };
    }

    if (uri === 'jira://boards') {
      const boards = await jiraClient.getBoards();
      return {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(boards.values, null, 2),
          },
        ],
      };
    }

    if (uri === 'jira://priorities') {
      const priorities = await jiraClient.getPriorities();
      return {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(priorities, null, 2),
          },
        ],
      };
    }

    if (uri === 'jira://statuses') {
      const statuses = await jiraClient.getStatuses();
      return {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(statuses, null, 2),
          },
        ],
      };
    }

    if (uri === 'jira://issuetypes') {
      const issueTypes = await jiraClient.getIssueTypes();
      return {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(issueTypes, null, 2),
          },
        ],
      };
    }

    throw new Error(`Unknown resource: ${uri}`);
  });

  // ==================== TOOLS ====================

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: [
        {
          name: 'get_issue',
          description: 'Get details of a specific Jira issue by its key (e.g., PROJ-123)',
          inputSchema: {
            type: 'object',
            properties: {
              issueKey: {
                type: 'string',
                description: 'The issue key (e.g., PROJ-123) or issue ID',
              },
            },
            required: ['issueKey'],
          },
        },
        {
          name: 'search_issues',
          description: 'Search for Jira issues using JQL (Jira Query Language). Examples: "project = PROJ", "assignee = currentUser()", "status = \'In Progress\'"',
          inputSchema: {
            type: 'object',
            properties: {
              jql: {
                type: 'string',
                description: 'JQL query string',
              },
              maxResults: {
                type: 'number',
                description: 'Maximum number of results (default: 20)',
              },
            },
            required: ['jql'],
          },
        },
        {
          name: 'create_issue',
          description: 'Create a new Jira issue in a project',
          inputSchema: {
            type: 'object',
            properties: {
              projectKey: {
                type: 'string',
                description: 'The project key (e.g., PROJ)',
              },
              summary: {
                type: 'string',
                description: 'The issue summary/title',
              },
              description: {
                type: 'string',
                description: 'The issue description',
              },
              issueType: {
                type: 'string',
                description: 'The issue type (e.g., Bug, Story, Task, Epic)',
                default: 'Task',
              },
              priority: {
                type: 'string',
                description: 'The priority (e.g., High, Medium, Low)',
              },
              labels: {
                type: 'array',
                items: { type: 'string' },
                description: 'Labels to add to the issue',
              },
            },
            required: ['projectKey', 'summary'],
          },
        },
        {
          name: 'update_issue',
          description: 'Update an existing Jira issue',
          inputSchema: {
            type: 'object',
            properties: {
              issueKey: {
                type: 'string',
                description: 'The issue key (e.g., PROJ-123)',
              },
              summary: {
                type: 'string',
                description: 'New summary/title',
              },
              description: {
                type: 'string',
                description: 'New description',
              },
              priority: {
                type: 'string',
                description: 'New priority',
              },
              labels: {
                type: 'array',
                items: { type: 'string' },
                description: 'New labels (replaces existing)',
              },
            },
            required: ['issueKey'],
          },
        },
        {
          name: 'delete_issue',
          description: 'Delete a Jira issue (use with caution!)',
          inputSchema: {
            type: 'object',
            properties: {
              issueKey: {
                type: 'string',
                description: 'The issue key (e.g., PROJ-123)',
              },
            },
            required: ['issueKey'],
          },
        },
        {
          name: 'transition_issue',
          description: 'Move an issue to a different status (e.g., "In Progress", "Done")',
          inputSchema: {
            type: 'object',
            properties: {
              issueKey: {
                type: 'string',
                description: 'The issue key (e.g., PROJ-123)',
              },
              transitionName: {
                type: 'string',
                description: 'The name of the transition/status to move to',
              },
            },
            required: ['issueKey', 'transitionName'],
          },
        },
        {
          name: 'get_transitions',
          description: 'Get available status transitions for an issue',
          inputSchema: {
            type: 'object',
            properties: {
              issueKey: {
                type: 'string',
                description: 'The issue key (e.g., PROJ-123)',
              },
            },
            required: ['issueKey'],
          },
        },
        {
          name: 'add_comment',
          description: 'Add a comment to a Jira issue',
          inputSchema: {
            type: 'object',
            properties: {
              issueKey: {
                type: 'string',
                description: 'The issue key (e.g., PROJ-123)',
              },
              comment: {
                type: 'string',
                description: 'The comment text',
              },
            },
            required: ['issueKey', 'comment'],
          },
        },
        {
          name: 'get_comments',
          description: 'Get all comments on a Jira issue',
          inputSchema: {
            type: 'object',
            properties: {
              issueKey: {
                type: 'string',
                description: 'The issue key (e.g., PROJ-123)',
              },
            },
            required: ['issueKey'],
          },
        },
        {
          name: 'assign_issue',
          description: 'Assign an issue to a user or unassign it',
          inputSchema: {
            type: 'object',
            properties: {
              issueKey: {
                type: 'string',
                description: 'The issue key (e.g., PROJ-123)',
              },
              assignee: {
                type: 'string',
                description: 'Account ID of the assignee, or leave empty to unassign',
              },
            },
            required: ['issueKey'],
          },
        },
        {
          name: 'get_projects',
          description: 'Get all Jira projects accessible to the current user',
          inputSchema: {
            type: 'object',
            properties: {},
          },
        },
        {
          name: 'get_project',
          description: 'Get details of a specific project',
          inputSchema: {
            type: 'object',
            properties: {
              projectKey: {
                type: 'string',
                description: 'The project key (e.g., PROJ)',
              },
            },
            required: ['projectKey'],
          },
        },
        {
          name: 'search_users',
          description: 'Search for Jira users by name or email',
          inputSchema: {
            type: 'object',
            properties: {
              query: {
                type: 'string',
                description: 'Search query (name or email)',
              },
            },
            required: ['query'],
          },
        },
        {
          name: 'get_boards',
          description: 'Get all Jira/Agile boards',
          inputSchema: {
            type: 'object',
            properties: {},
          },
        },
        {
          name: 'get_sprints',
          description: 'Get sprints for a specific board',
          inputSchema: {
            type: 'object',
            properties: {
              boardId: {
                type: 'number',
                description: 'The board ID',
              },
            },
            required: ['boardId'],
          },
        },
        {
          name: 'get_sprint_issues',
          description: 'Get all issues in a specific sprint',
          inputSchema: {
            type: 'object',
            properties: {
              sprintId: {
                type: 'number',
                description: 'The sprint ID',
              },
            },
            required: ['sprintId'],
          },
        },
        {
          name: 'get_my_issues',
          description: 'Get all issues assigned to the current user',
          inputSchema: {
            type: 'object',
            properties: {
              status: {
                type: 'string',
                description: 'Filter by status (e.g., "In Progress", "To Do")',
              },
            },
          },
        },
      ],
    };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    try {
      switch (name) {
        case 'get_issue': {
          const { issueKey } = GetIssueSchema.parse(args);
          const issue = await jiraClient.getIssue(issueKey);
          return {
            content: [
              {
                type: 'text',
                text: formatIssue(issue),
              },
            ],
          };
        }

        case 'search_issues': {
          const { jql, maxResults } = SearchIssuesSchema.parse(args);
          const result = await jiraClient.searchIssues(jql, maxResults);
          
          if (result.issues.length === 0) {
            return {
              content: [
                {
                  type: 'text',
                  text: 'No issues found matching the query.',
                },
              ],
            };
          }

          const issuesList = result.issues
            .map((issue) => `- **${issue.key}**: ${issue.fields.summary} [${issue.fields.status.name}]`)
            .join('\n');

          return {
            content: [
              {
                type: 'text',
                text: `Found ${result.total} issues (showing ${result.issues.length}):\n\n${issuesList}`,
              },
            ],
          };
        }

        case 'create_issue': {
          const payload = CreateIssueSchema.parse(args);
          const result = await jiraClient.createIssue(payload);
          return {
            content: [
              {
                type: 'text',
                text: `✅ Issue created successfully!\n\n**Key**: ${result.key}\n**URL**: ${result.self}`,
              },
            ],
          };
        }

        case 'update_issue': {
          const { issueKey, ...updates } = UpdateIssueSchema.parse(args);
          await jiraClient.updateIssue(issueKey, updates);
          return {
            content: [
              {
                type: 'text',
                text: `✅ Issue ${issueKey} updated successfully!`,
              },
            ],
          };
        }

        case 'delete_issue': {
          const { issueKey } = GetIssueSchema.parse(args);
          await jiraClient.deleteIssue(issueKey);
          return {
            content: [
              {
                type: 'text',
                text: `✅ Issue ${issueKey} deleted successfully!`,
              },
            ],
          };
        }

        case 'transition_issue': {
          const { issueKey, transitionName } = TransitionIssueSchema.parse(args);
          
          // Get available transitions
          const { transitions } = await jiraClient.getTransitions(issueKey);
          const transition = transitions.find(
            (t) => t.name.toLowerCase() === transitionName.toLowerCase()
          );
          
          if (!transition) {
            const availableTransitions = transitions.map((t) => t.name).join(', ');
            return {
              content: [
                {
                  type: 'text',
                  text: `❌ Transition "${transitionName}" not available.\n\nAvailable transitions: ${availableTransitions}`,
                },
              ],
            };
          }

          await jiraClient.transitionIssue(issueKey, transition.id);
          return {
            content: [
              {
                type: 'text',
                text: `✅ Issue ${issueKey} transitioned to "${transition.to.name}"!`,
              },
            ],
          };
        }

        case 'get_transitions': {
          const { issueKey } = GetIssueSchema.parse(args);
          const { transitions } = await jiraClient.getTransitions(issueKey);
          
          const transitionsList = transitions
            .map((t) => `- **${t.name}** → ${t.to.name}`)
            .join('\n');

          return {
            content: [
              {
                type: 'text',
                text: `Available transitions for ${issueKey}:\n\n${transitionsList}`,
              },
            ],
          };
        }

        case 'add_comment': {
          const { issueKey, comment } = AddCommentSchema.parse(args);
          await jiraClient.addComment(issueKey, comment);
          return {
            content: [
              {
                type: 'text',
                text: `✅ Comment added to ${issueKey}!`,
              },
            ],
          };
        }

        case 'get_comments': {
          const { issueKey } = GetIssueSchema.parse(args);
          const { comments } = await jiraClient.getComments(issueKey);
          
          if (comments.length === 0) {
            return {
              content: [
                {
                  type: 'text',
                  text: `No comments on ${issueKey}.`,
                },
              ],
            };
          }

          const commentsList = comments
            .map((c) => {
              const body = typeof c.body === 'string' ? c.body : JSON.stringify(c.body);
              return `**${c.author.displayName}** (${c.created}):\n${body}`;
            })
            .join('\n\n---\n\n');

          return {
            content: [
              {
                type: 'text',
                text: `Comments on ${issueKey}:\n\n${commentsList}`,
              },
            ],
          };
        }

        case 'assign_issue': {
          const { issueKey, assignee } = AssignIssueSchema.parse(args);
          await jiraClient.assignIssue(issueKey, assignee || null);
          return {
            content: [
              {
                type: 'text',
                text: assignee
                  ? `✅ Issue ${issueKey} assigned!`
                  : `✅ Issue ${issueKey} unassigned!`,
              },
            ],
          };
        }

        case 'get_projects': {
          const projects = await jiraClient.getProjects();
          const projectList = projects
            .map((p) => `- **${p.key}**: ${p.name} (${p.projectTypeKey})`)
            .join('\n');

          return {
            content: [
              {
                type: 'text',
                text: `Found ${projects.length} projects:\n\n${projectList}`,
              },
            ],
          };
        }

        case 'get_project': {
          const { projectKey } = GetProjectSchema.parse(args);
          const project = await jiraClient.getProject(projectKey);
          return {
            content: [
              {
                type: 'text',
                text: `**${project.name}** (${project.key})\n\nType: ${project.projectTypeKey}`,
              },
            ],
          };
        }

        case 'search_users': {
          const { query } = SearchUsersSchema.parse(args);
          const users = await jiraClient.searchUsers(query);
          
          if (users.length === 0) {
            return {
              content: [
                {
                  type: 'text',
                  text: 'No users found.',
                },
              ],
            };
          }

          const userList = users
            .map((u) => `- **${u.displayName}** (${u.emailAddress}) - ID: ${u.accountId}`)
            .join('\n');

          return {
            content: [
              {
                type: 'text',
                text: `Found ${users.length} users:\n\n${userList}`,
              },
            ],
          };
        }

        case 'get_boards': {
          const boards = await jiraClient.getBoards();
          const boardList = boards.values
            .map((b) => `- **${b.name}** (ID: ${b.id}, Type: ${b.type})`)
            .join('\n');

          return {
            content: [
              {
                type: 'text',
                text: `Found ${boards.values.length} boards:\n\n${boardList}`,
              },
            ],
          };
        }

        case 'get_sprints': {
          const { boardId } = GetSprintsSchema.parse(args);
          const sprints = await jiraClient.getSprints(boardId);
          
          const sprintList = sprints.values
            .map((s) => `- **${s.name}** (ID: ${s.id}, State: ${s.state})`)
            .join('\n');

          return {
            content: [
              {
                type: 'text',
                text: `Found ${sprints.values.length} sprints:\n\n${sprintList}`,
              },
            ],
          };
        }

        case 'get_sprint_issues': {
          const { sprintId } = GetSprintIssuesSchema.parse(args);
          const result = await jiraClient.getSprintIssues(sprintId);
          
          if (result.issues.length === 0) {
            return {
              content: [
                {
                  type: 'text',
                  text: 'No issues in this sprint.',
                },
              ],
            };
          }

          const issuesList = result.issues
            .map((issue) => `- **${issue.key}**: ${issue.fields.summary} [${issue.fields.status.name}]`)
            .join('\n');

          return {
            content: [
              {
                type: 'text',
                text: `Issues in sprint:\n\n${issuesList}`,
              },
            ],
          };
        }

        case 'get_my_issues': {
          const status = (args as { status?: string })?.status;
          let jql = 'assignee = currentUser()';
          if (status) {
            jql += ` AND status = "${status}"`;
          }
          jql += ' ORDER BY updated DESC';

          const result = await jiraClient.searchIssues(jql, 50);
          
          if (result.issues.length === 0) {
            return {
              content: [
                {
                  type: 'text',
                  text: 'No issues assigned to you.',
                },
              ],
            };
          }

          const issuesList = result.issues
            .map((issue) => `- **${issue.key}**: ${issue.fields.summary} [${issue.fields.status.name}]`)
            .join('\n');

          return {
            content: [
              {
                type: 'text',
                text: `Your issues (${result.total} total):\n\n${issuesList}`,
              },
            ],
          };
        }

        default:
          throw new Error(`Unknown tool: ${name}`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [
          {
            type: 'text',
            text: `❌ Error: ${message}`,
          },
        ],
        isError: true,
      };
    }
  });

  // Start the server
  const transport = new StdioServerTransport();
  await server.connect(transport);
  
  console.error('Jira MCP Server running on stdio');
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});

