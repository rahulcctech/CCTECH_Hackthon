<<<<<<< HEAD
# Jira MCP Server

A **Model Context Protocol (MCP)** server that enables AI assistants to interact with Jira. Built for the CCTECH Hackathon.

## 🚀 Features

This MCP server provides comprehensive Jira integration with the following capabilities:

### Issue Management
- **Get Issue** - Retrieve detailed information about a specific issue
- **Search Issues** - Search using JQL (Jira Query Language)
- **Create Issue** - Create new issues with full field support
- **Update Issue** - Modify existing issues
- **Delete Issue** - Remove issues (with caution!)
- **Transition Issue** - Move issues between statuses
- **Assign Issue** - Assign/unassign issues to users

### Comments
- **Add Comment** - Add comments to issues
- **Get Comments** - Retrieve all comments on an issue

### Projects & Users
- **Get Projects** - List all accessible projects
- **Get Project** - Get details of a specific project
- **Search Users** - Find users by name or email

### Agile/Scrum
- **Get Boards** - List all Jira boards
- **Get Sprints** - Get sprints for a board
- **Get Sprint Issues** - List issues in a sprint
- **Get My Issues** - Get issues assigned to current user

## 📋 Prerequisites

- Node.js 18.0.0 or higher
- A Jira Cloud account
- Jira API token

## 🔧 Installation

1. **Clone or navigate to the project:**
   ```bash
   cd CCTECH_Hackthon
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Build the project:**
   ```bash
   npm run build
   ```

## ⚙️ Configuration

### Getting Your Jira API Token

1. Go to [Atlassian API Tokens](https://id.atlassian.com/manage-profile/security/api-tokens)
2. Click "Create API token"
3. Give it a label (e.g., "MCP Server")
4. Copy the generated token

### Environment Variables

Create a `.env` file in the project root (you can copy from `env.example.txt`):

```env
JIRA_BASE_URL=https://your-domain.atlassian.net
JIRA_EMAIL=your-email@example.com
JIRA_API_TOKEN=your-api-token-here
```

## 🖥️ Usage with Cursor

### Setting up in Cursor

1. Open Cursor Settings
2. Navigate to **Features** → **MCP Servers**
3. Click **Add MCP Server**
4. Configure with:

```json
{
  "mcpServers": {
    "jira": {
      "command": "node",
      "args": ["C:\\Users\\Aditya Rajput\\Desktop\\CCTECH_Hackthon\\dist\\index.js"],
      "env": {
        "JIRA_BASE_URL": "https://your-domain.atlassian.net",
        "JIRA_EMAIL": "your-email@example.com",
        "JIRA_API_TOKEN": "your-api-token"
      }
    }
  }
}
```

### Alternative: Using npx (after publishing)

```json
{
  "mcpServers": {
    "jira": {
      "command": "npx",
      "args": ["jira-mcp-server"],
      "env": {
        "JIRA_BASE_URL": "https://your-domain.atlassian.net",
        "JIRA_EMAIL": "your-email@example.com",
        "JIRA_API_TOKEN": "your-api-token"
      }
    }
  }
}
```

## 🛠️ Available Tools

Once connected, you can ask the AI to perform these actions:

### Issue Operations

| Tool | Description | Example Prompt |
|------|-------------|----------------|
| `get_issue` | Get issue details | "Get details of PROJ-123" |
| `search_issues` | Search with JQL | "Find all open bugs in project PROJ" |
| `create_issue` | Create new issue | "Create a bug in PROJ titled 'Login fails'" |
| `update_issue` | Update issue | "Update PROJ-123 priority to High" |
| `delete_issue` | Delete issue | "Delete issue PROJ-123" |
| `transition_issue` | Change status | "Move PROJ-123 to Done" |
| `assign_issue` | Assign issue | "Assign PROJ-123 to John" |

### Comment Operations

| Tool | Description | Example Prompt |
|------|-------------|----------------|
| `add_comment` | Add comment | "Add comment to PROJ-123: 'Working on this'" |
| `get_comments` | Get comments | "Show comments on PROJ-123" |

### Project & Sprint Operations

| Tool | Description | Example Prompt |
|------|-------------|----------------|
| `get_projects` | List projects | "Show all Jira projects" |
| `get_boards` | List boards | "Show all Jira boards" |
| `get_sprints` | Get sprints | "Show sprints for board 1" |
| `get_sprint_issues` | Sprint issues | "Show issues in sprint 5" |
| `get_my_issues` | My issues | "Show my assigned issues" |

## 📝 JQL Examples

The `search_issues` tool supports full JQL. Here are some examples:

```
# All open issues in a project
project = PROJ AND status != Done

# Bugs assigned to me
assignee = currentUser() AND issuetype = Bug

# High priority issues updated this week
priority = High AND updated >= -1w

# Issues in current sprint
sprint in openSprints()

# Overdue issues
duedate < now() AND status != Done
```

## 🔌 Available Resources

The server also exposes these resources for direct access:

| URI | Description |
|-----|-------------|
| `jira://projects` | All accessible projects |
| `jira://myself` | Current authenticated user |
| `jira://boards` | All Jira boards |
| `jira://priorities` | Available priorities |
| `jira://statuses` | Available statuses |
| `jira://issuetypes` | Available issue types |

## 🧪 Development

```bash
# Run in development mode (with hot reload)
npm run dev

# Build for production
npm run build

# Run production build
npm start
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## 📄 License

MIT License - feel free to use this in your projects!

## 🏆 CCTECH Hackathon

Built with ❤️ for the CCTECH Hackathon. This project demonstrates the power of MCP servers in enabling AI assistants to interact with enterprise tools like Jira.

---

## Troubleshooting

### Common Issues

**"Missing required Jira configuration"**
- Ensure all three environment variables are set
- Check that JIRA_BASE_URL doesn't have a trailing slash

**"401 Unauthorized"**
- Verify your API token is correct
- Ensure you're using the email associated with your Atlassian account
- Make sure the API token hasn't expired

**"404 Not Found"**
- Check that the issue key or project key exists
- Verify you have permission to access the resource

**"Cannot find transitions"**
- The issue might already be in the target status
- Check the workflow configuration in Jira

=======
# CCTECH_Hackthon
AI hackthon within CCTech
>>>>>>> 051bd89c2a5bf1c4f3bd4aa189b14ec5e8c991b4
