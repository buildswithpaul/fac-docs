# Frappe Assistant Core Architecture

## Overview

Frappe Assistant Core is built on a modular plugin architecture that separates core functionality from optional features. This design enables clean separation of concerns, extensibility, and maintainability while following Frappe framework standards.

## System Architecture

```mermaid
graph TB
    subgraph "MCP Client"
        Client[Claude Desktop / Claude Web<br/>MCP Inspector / Custom Clients]
    end

    subgraph "OAuth 2.0 Layer"
        Discovery["/.well-known/openid-configuration<br/>OAuth Discovery"]
        AuthServer[OAuth Authorization Server<br/>authorize, token, introspect]
    end

    subgraph "Frappe Assistant Core"
        subgraph "MCP StreamableHTTP Endpoint"
            Endpoint["/api/method/.../fac_endpoint.handle_mcp"]
            TokenValidation[Bearer Token Validation]
            MCPServer[Custom FAC MCP Server<br/>JSON-RPC 2.0 Handler]
        end

        subgraph "Tool Registry"
            ToolRegistry[Tool Registry<br/>Tool Discovery & Execution]
            PluginManager[Plugin Manager<br/>Discovery, Validation, Lifecycle]
        end

        subgraph "Plugin System"
            subgraph "Core Plugin - Always Enabled (20 tools)"
                CoreTools["Document tools (create, get, update, submit, delete, list)<br/>Search (search_documents, chatgpt_search, chatgpt_fetch)<br/>Metadata (get_doctype_info)<br/>Reports (report_list, report_requirements, generate_report)<br/>Workflow (run_workflow, get_pending_approvals)<br/>Email (send_email)<br/>Builder checks (test_as_user, sandbox_reference, recent_errors)"]
            end

            subgraph "Data Science Plugin - Optional (3 tools)"
                DataScienceTools["run_python_code<br/>run_database_query<br/>extract_file_content"]
            end

            subgraph "FACO Plugin - Optional, FAC Cloud only (20 tools)"
                FacoTools["generate_document, attach_chat_file, recall_conversations<br/>browser_get_form_data, browser_get_page_context<br/>browser_capture_diagnostics, browser_navigate_to<br/>browser_take_screenshot, browser_wait_for_page, test_page_as<br/>get_crm_activity, send_crm_email<br/>add_crm_activity, convert_crm_lead<br/>reply_to_helpdesk_ticket<br/>list_insights_dashboards, get_insights_dashboard, get_insights_chart<br/>customisation_impact, check_build_plan"]
            end

            subgraph "Migration Plugin - Optional (16 tools)"
                MigrationTools["Import sessions (start_import_session, get_import_schema, set_column_mapping, dry_run_import, start_import)<br/>Opening stock, invoices and balances<br/>Migration plans (plan_migration, run_migration_plan, stop_migration_plan)<br/>Chart of accounts (import_chart_of_accounts, replace_chart_of_accounts)"]
            end

            subgraph "Visualization Plugin - Optional (3 tools)"
                VisualizationTools["create_dashboard<br/>create_dashboard_chart<br/>list_user_dashboards"]
            end

            subgraph "Custom Tools Plugin - Always Enabled"
                CustomTools["Discovers tools registered by other apps<br/>via the 'assistant_tools' hook"]
            end
        end

        subgraph "External App Tools via Hooks"
            ExternalTools["Tools from other Frappe apps<br/>via 'assistant_tools' hook"]
        end
    end

    subgraph "Frappe Framework"
        Database[Database ORM]
        Permissions[Permission System<br/>Role-Based Access Control]
        Sessions[Session Management]
        Audit[Audit Logging]
    end

    %% OAuth Flow
    Client -->|Discover OAuth| Discovery
    Client -->|Authenticate| AuthServer
    Client -->|MCP Request + Bearer Token| Endpoint

    %% MCP Processing Flow
    Endpoint --> TokenValidation
    TokenValidation -->|Valid Token| MCPServer
    MCPServer --> ToolRegistry

    %% Tool Discovery
    ToolRegistry --> PluginManager
    PluginManager --> CoreTools
    PluginManager --> DataScienceTools
    PluginManager --> VisualizationTools
    PluginManager --> CustomTools
    ToolRegistry --> ExternalTools

    %% Tool Execution Flow
    CoreTools --> Database
    CoreTools --> Permissions
    DataScienceTools --> Database
    VisualizationTools --> Database
    ExternalTools --> Database

    %% Audit & Sessions
    TokenValidation --> Sessions
    ToolRegistry --> Audit
    CoreTools --> Audit

    %% Styling
    classDef clientStyle fill:#e3f2fd,stroke:#1976d2,stroke-width:2px
    classDef oauthStyle fill:#f3e5f5,stroke:#7b1fa2,stroke-width:2px
    classDef endpointStyle fill:#fff3e0,stroke:#f57c00,stroke-width:2px
    classDef registryStyle fill:#e1f5fe,stroke:#0277bd,stroke-width:2px
    classDef pluginStyle fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px
    classDef frappeStyle fill:#fce4ec,stroke:#c2185b,stroke-width:2px

    class Client clientStyle
    class Discovery,AuthServer oauthStyle
    class Endpoint,TokenValidation,MCPServer endpointStyle
    class ToolRegistry,PluginManager registryStyle
    class CoreTools,DataScienceTools,VisualizationTools,CustomTools,ExternalTools pluginStyle
    class Database,Permissions,Sessions,Audit frappeStyle
```

## Core Components

### 1. MCP Protocol Layer

The Model Context Protocol (MCP) layer handles communication between AI assistants and the Frappe system using **StreamableHTTP** transport with OAuth 2.0 authentication.

**Key Components:**

- **Custom MCP Server** (`mcp/server.py`): Custom implementation with proper JSON serialization
- **OAuth 2.0 Authentication** (`api/fac_endpoint.py`): Bearer token validation per RFC 9728
- **Protocol Handlers**: Process MCP requests and responses (JSON-RPC 2.0)
- **Request Validation**: Ensure proper protocol compliance
- **Response Formatting**: Convert internal responses to MCP format with `default=str`
- **Error Handling**: Standardized error responses with full tracebacks

**Implementation:**

```
api/
├── fac_endpoint.py              # Main MCP endpoint with OAuth validation
├── oauth_discovery.py           # RFC-compliant OAuth discovery endpoints
├── oauth_wellknown_renderer.py  # Custom page renderer for .well-known
├── oauth_registration.py        # Dynamic client registration (RFC 7591)
└── oauth_cors.py                # CORS handling for public clients

mcp/
├── server.py                    # Custom MCPServer implementation
├── protocol.py                  # Era routing, header checks, server/discover, result decoration
├── skills.py                    # skills/list, skills/get and skill:// SKILL.md reads
├── confirmation.py              # Signed one-time consent for destructive tool calls
├── tasks.py                     # FAC MCP Task rows, tasks/get and tasks/cancel
├── task_adapters.py             # Per-tool progress: reports, imports, migration plans
├── tool_result.py               # One finish step for every tool result (fencing, isError)
└── tool_adapter.py              # BaseTool to MCP adapter
```

**Transport:** StreamableHTTP (HTTP POST requests)
**Protocol:** MCP 2024-11-05 to 2025-11-25 (handshake era) and 2026-07-28 (stateless era), JSON-RPC 2.0
**Endpoint:** `/api/method/frappe_assistant_core.api.fac_endpoint.handle_mcp`
**Authentication:** OAuth 2.0 Bearer tokens

**Protocol eras and extensions:**

`mcp/protocol.py` decides each request's era. A handshake-era client starts with `initialize`, and
`negotiate_handshake_version` answers with the version it asked for, or 2025-11-25 when FAC does not
serve that one. A stateless-era (2026-07-28) request carries its version
and client capabilities on every request, and the server reads from them what the client can take.
In that era only, the server also offers three things. `server/discover` advertises the skills and
tasks extensions, and `mcp/skills.py` serves the Published Workflow skills as `skill://` SKILL.md
files. For a client that declares form elicitation, `delete_document`, a cancel through
`document_action` or `run_workflow`, and `send_email` first answer `input_required`; the retry must
carry the user's answer and a signed, single-use `requestState` from `mcp/confirmation.py`. For a
client that declares the tasks extension, `generate_report`, `start_import` and `run_migration_plan`
answer with a task when their work is queued; `mcp/tasks.py` stores a `FAC MCP Task` row that points
at the Prepared Report, import session or plan, and rebuilds the result from it on each `tasks/get`.
FAC Chat declares neither capability, so it behaves as before. See
[API Overview](../api/overview#tasks) for the wire details.

**Why Custom MCP Server?**

We built a custom MCP server implementation instead of using generic libraries because:

1. **JSON Serialization**: Handles Frappe's datetime, Decimal, and other non-JSON types with `default=str`
2. **Frappe Integration**: Direct integration with Frappe's session, permissions, and ORM
3. **No Pydantic Dependency**: Lighter, simpler, Frappe-native implementation
4. **Better Debugging**: Full error tracebacks and comprehensive logging
5. **Performance**: Optimized for Frappe's architecture

**OAuth 2.0 Integration:**

The MCP endpoint implements OAuth 2.0 Protected Resource (RFC 9728):

```python
# Extract Bearer token from Authorization header
auth_header = frappe.request.headers.get("Authorization", "")

if not auth_header.startswith("Bearer "):
    # Return 401 with WWW-Authenticate header
    return unauthorized_response()

# Validate token using Frappe's OAuth Bearer Token doctype.
# stored_oauth_token() gives the form this Frappe keeps: the token itself, or
# its SHA-256 on releases that hash OAuth tokens.
token = auth_header[7:]
bearer_token = frappe.get_doc("OAuth Bearer Token", {"access_token": stored_oauth_token(token)})

# Check token status and expiration
if bearer_token.status != "Active" or token_expired:
    return unauthorized_response()

# Set user session
frappe.set_user(bearer_token.user)
```

**Discovery Endpoints:**

- `/.well-known/openid-configuration` - OpenID Connect discovery
- `/.well-known/oauth-authorization-server` - OAuth server metadata (RFC 8414)
- `/.well-known/oauth-protected-resource` - Protected resource metadata (RFC 9728)

See [MCP StreamableHTTP Guide](MCP_STREAMABLEHTTP_GUIDE.md) for complete details.

### 2. Tool Registry

The tool registry manages discovery, registration, and execution of all available tools through a clean plugin architecture with support for external app tools.

**Architecture:**

```python
ToolRegistry
├── Plugin Manager Integration
│   ├── Uses PluginManager for plugin discovery
│   ├── Loads tools from enabled plugins
│   └── Manages plugin lifecycle
├── External App Discovery
│   ├── Discovers tools via app hooks
│   ├── Loads tools from assistant_tools hook
│   └── Supports multi-app tool development
├── Tool Management
│   ├── Instantiates tool classes
│   ├── Manages tool metadata
│   └── Provides unified tool access
└── Permission Filtering
    ├── Checks user permissions
    ├── Filters available tools
    └── Returns accessible tools only
```

**Features:**

- **Multi-Source Discovery**: Tools from plugins and external apps
- **Clean Architecture**: Thread-safe plugin management
- **Runtime Management**: Enable/disable plugins through web interface
- **Permission Integration**: Only accessible tools are exposed
- **Configuration Support**: Hierarchical tool configuration

### 3. Base Tool Architecture

All tools inherit from a common base class that provides standardized functionality.

```python
BaseTool (Abstract)
├── Metadata Management
│   ├── name: str
│   ├── description: str
│   ├── inputSchema: Dict
│   └── requires_permission: Optional[str]
├── Validation System
│   ├── validate_arguments()
│   ├── check_permission()
│   └── _validate_type()
├── Execution Framework
│   ├── execute() [Abstract]
│   ├── _safe_execute()
│   └── Error handling
└── MCP Integration
    ├── to_mcp_format()
    ├── get_metadata()
    └── Protocol compliance
```

**Benefits:**

- **Consistent Interface**: All tools follow same patterns
- **Built-in Validation**: Automatic argument and permission checking
- **Error Handling**: Standardized error capture and reporting; a `PermissionError` that Frappe raises without a message is reported with the reason Frappe stored for it
- **MCP Compliance**: Automatic protocol formatting

### 4. Plugin System

The plugin system enables modular functionality that can be enabled/disabled as needed, with clean architecture and thread-safe operations.

**Plugin Architecture:**

```python
BasePlugin (Abstract)
├── Plugin Information
│   ├── get_info() [Abstract]
│   ├── get_capabilities()
│   └── Plugin metadata
├── Tool Management
│   ├── get_tools() [Abstract]
│   ├── Tool registration
│   └── Tool lifecycle
├── Environment Validation
│   ├── validate_environment() [Abstract]
│   ├── Dependency checking
│   └── Permission validation
└── Lifecycle Hooks
    ├── on_enable()
    ├── on_disable()
    ├── on_server_start()
    └── on_server_stop()
```

**Plugin Manager (Clean Architecture):**

- **Thread-Safe Discovery**: Safe plugin directory scanning with proper locking
- **State Persistence**: Plugin states persist via FAC Plugin Configuration DocType
- **Atomic Operations**: Plugin enable/disable with individual DocType records (no JSON parsing)
- **Cross-Worker Consistency**: Database-backed state ensures consistency in multi-worker Gunicorn environments
- **Environment Validation**: Comprehensive dependency and environment checking
- **Configuration Management**: Integration with Frappe settings and site configuration
- **Error Recovery**: Specific exceptions with proper recovery mechanisms

**Plugin Configuration Storage (FAC Plugin Configuration DocType):**

Each plugin's enabled/disabled state is stored as an individual DocType record:

```
FAC Plugin Configuration
├── plugin_name: Data (Primary Key, autoname)
├── display_name: Data
├── enabled: Check (0 or 1)
├── description: Small Text
├── discovered_at: Datetime
└── last_toggled_at: Datetime
```

**Benefits of DocType-Based Storage:**
- **Atomic Updates**: Single row UPDATE instead of read-modify-write JSON
- **Multi-Worker Safe**: No race conditions in Gunicorn environments
- **Standard Frappe Caching**: Works correctly with `frappe.get_doc()` patterns
- **Proper Cache Invalidation**: `on_update()` hook automatically clears caches
- **Audit Trail**: Built-in `track_changes` for modification history

### 5. Tool Management System

The Tool Management System provides granular control over individual tools, enabling administrators to configure access at the tool level.

**Tool Configuration Storage (FAC Tool Configuration DocType):**

Each tool has an individual configuration record:

```
FAC Tool Configuration
├── tool_name: Data (Primary Key, autoname)
├── plugin_name: Data
├── enabled: Check (0 or 1)
├── tool_category: Select (read_only, write, read_write, privileged)
├── auto_detected_category: Data (read-only)
├── category_override: Check
├── description: Small Text
├── source_app: Data (read-only)
├── module_path: Data (read-only)
├── role_access_mode: Select (Allow All, Restrict to Listed Roles)
└── role_access: Table (FAC Tool Role Access)
```

**Tool Categories:**

| Category | Description | Example Tools |
|----------|-------------|---------------|
| `read_only` | Only reads data | `get_document`, `list_documents` |
| `write` | Creates or modifies data | `create_document`, `update_document` |
| `read_write` | Both reads and modifies | Mixed operation tools |
| `privileged` | Elevated access (delete, code exec) | `delete_document`, `run_python_code` |

**Role-Based Access Control:**

- **Allow All** - All users can access the tool
- **Restrict to Listed Roles** - Only specified roles can access

**Key Features:**
- **Automatic Category Detection** - AST-based code analysis detects tool operations
- **Individual Tool Toggle** - Enable/disable specific tools
- **Role-Based Access** - Restrict sensitive tools to specific roles
- **Cache Invalidation** - Changes propagate immediately

### 6. Tool Development Methods

The system supports two primary methods for tool development:

#### **Method 1: External App Tools (Recommended)**

Tools can be developed in any Frappe app using the hooks system:

```python
# In your_app/hooks.py
assistant_tools = [
    "your_app.assistant_tools.sales_analyzer.SalesAnalyzer",
    "your_app.assistant_tools.inventory_tool.InventoryTool"
]

# Optional: App-level configuration overrides
assistant_tool_configs = {
    "sales_analyzer": {
        "timeout": 60,
        "max_records": 5000
    }
}
```

**Benefits:**

- No modification needed to frappe_assistant_core
- Tools stay with your business logic
- Easy maintenance and deployment
- Support for app-specific configurations

#### **Method 2: Internal Plugin Tools**

Tools developed within frappe_assistant_core plugins for core functionality.

### 7. Current Plugin Implementations

The system currently includes several production-ready plugins:

#### **Core Plugin** (`plugins/core/`) - Always Enabled

Essential functionality that's always available:

1. **Document Tools** (`plugins/core/tools/document_*.py`)

   - Create, read, update, delete operations
   - List and bulk operations
   - Transaction support

2. **Search Tools** (`plugins/core/tools/search_documents.py`, `chatgpt_search.py`, `chatgpt_fetch.py`)

   - `search_documents` — text search across DocTypes
   - `chatgpt_search` / `chatgpt_fetch` — OpenAI MCP-compatible adapters wrapping the above
   - FAC 3.0 collapsed the previous four search tools (`search`, `search_doctype`,
     `search_link`, `fetch`) into `search_documents`

3. **Metadata Tools** (`plugins/core/tools/metadata_*.py`)

   - DocType structure exploration
   - Field information and validation
   - System metadata access

4. **Report Tools** (`plugins/core/tools/report_*.py`)

   - Report execution and management
   - Parameter handling
   - Result formatting

5. **Workflow Tools** (`plugins/core/tools/workflow_*.py`)
   - Workflow action execution
   - Status checking and querying
   - Approval queue management

#### **Data Science Plugin** (`plugins/data_science/`) - Optional

Advanced analytics, visualization, and file processing capabilities:

1. **Python Execution** (`run_python_code.py`)

   - Safe Python code execution with Frappe context
   - Pandas DataFrame integration
   - Custom business logic execution

2. **Database Queries** (`run_database_query.py`)

   - Read-only `SELECT` queries, System Manager only
   - At most 1,000 rows per query

3. **File Content Extraction** (`extract_file_content.py`)

   - Multi-format file processing (PDF, images, CSV, Excel, DOCX)
   - OCR capabilities for scanned documents
   - Table extraction from PDFs
   - Structured data parsing from spreadsheets
   - Content preparation for LLM analysis

**Dependencies:** pandas, numpy, matplotlib, seaborn, plotly, scipy, pypdf, Pillow, python-docx, pytesseract
**Environment Validation:** Automatic dependency checking on plugin load

#### **FACO Plugin** (`plugins/faco/`) - Optional

Document generation, the user's past chats and browser automation.

**Reachable only from FAC Cloud.** Each of these tools needs something no other MCP
client can give it: the browser tools run inside the FAC Chat page and reach it over
Socket.IO, and `generate_document` renders through FAC Chat's rich-block renderer. The
MCP endpoint therefore drops them from `tools/list` — and so from `tools/call`, which
resolves names against the same per-request registry — for every caller it does not
recognise as FAC Cloud. Recognition comes from the OAuth client the request's bearer
token belongs to (`utils/mcp_caller.py`), never from anything the client asserts about
itself. A plugin opts in by overriding `BasePlugin.is_fac_cloud_only()`.

**Their skills follow them.** The same check keeps FACO-only skills out of `resources/list`,
`resources/read`, `skills/list` and `skills/get` for other callers, where a hidden skill
answers exactly like one that does not exist (`mcp/skill_audience.py`). A skill is
FACO-only when it documents a tool a FAC Cloud-only plugin declares, enabled or not, or
when its `system_skills.json` entry carries `"fac_cloud_only": true`: the rich chat
fences, FAC Pages, CRM follow-up, Frappe app pages and FAC Bot in Raven. FAC's own
screens read skills over a session cookie, not this endpoint, and still list every one.

`send_email` carried no such dependency and lives in the **core** plugin, where every
MCP client can still reach it.

1. **Documents** (`generate_document.py`)

   - Render rich-block content to an HTML/PDF document

2. **Browser Tools** (`browser_*.py`)

   - `browser_get_form_data`, `browser_get_page_context` — read the user's current page
   - `browser_capture_diagnostics` — console/network errors + a screenshot
   - `browser_navigate_to`, `browser_take_screenshot`, `browser_wait_for_page` — drive the user's browser

   These act on the connected client's own browser session (the FAC Chat Desk widget, or
   an MCP client with the matching browser bridge), not on the server.

#### **Visualization Plugin** (`plugins/visualization/`) - Optional

Professional dashboard and chart creation system:

1. **Dashboard Creation** (`create_dashboard.py`)
   - Create Frappe dashboards with multiple charts
   - Chart configuration with proper mappings
   - Time series support with date field detection

2. **Chart Creation** (`create_dashboard_chart.py`)
   - Create individual Dashboard Chart documents
   - Support for bar, line, pie, donut, percentage, heatmap charts
   - Time series configuration for temporal data
   - Field validation using DocType metadata

3. **Dashboard Management** (`list_user_dashboards.py`)
   - List user's accessible Frappe dashboards
   - Dashboard discovery and management

**Dependencies:** matplotlib, pandas, numpy

#### **Custom Tools Plugin** (`plugins/custom_tools/`) - Optional

User-defined custom tools for specific business requirements:

- Placeholder for organization-specific tools
- Custom business logic implementation
- Domain-specific functionality

## Data Flow

### 1. Request Processing

```
Client Request
↓
MCP Protocol Handler
↓
Request Validation
↓
Tool Registry Lookup
↓
Permission Check
↓
Tool Execution
↓
Response Formatting
↓
Client Response
```

### 2. File Processing Flow (New)

```
File Request (via MCP)
↓
File DocType Access (Frappe)
↓
Permission Validation
↓
File Content Retrieval
↓
Format Detection (PDF/Image/CSV/etc.)
↓
Content Extraction
├── PDF → Text/Tables Extraction
├── Image → OCR Processing
├── CSV/Excel → Data Parsing
└── DOCX → Document Reading
↓
Content Normalization
↓
Return to LLM (via MCP)
↓
LLM Processing & Analysis
```

### 3. Tool Discovery

```
Server Start
↓
Tool Registry Initialization
↓
Plugin Manager Query
↓
Plugin Discovery (plugins/*/plugin.py)
↓
Plugin Tool Loading
↓
Registry Population
↓
Permission Filtering
```

### 4. Plugin Lifecycle

```
Plugin Discovery
↓
Environment Validation
↓
Dependency Check
↓
Configuration Load
↓
Tool Registration
↓
Lifecycle Hook Execution
```

## Security Architecture

Frappe Assistant Core implements a **comprehensive multi-layer security framework** that provides enterprise-grade security for AI assistant operations in business environments.

### 1. Multi-Layer Security Framework

#### **Security Layers Overview**

```
Layer 1: Role-Based Tool Access Control
    ↓
Layer 2: DocType Access Restrictions
    ↓
Layer 3: Frappe Permission Integration
    ↓
Layer 4: Document-Level Permissions (Row-Level Security)
    ↓
Layer 5: Field-Level Data Protection
    ↓
Layer 6: Audit Trail & Monitoring
```

#### **Core Security Components**

**1. Role-Based Access Control**

FAC ships 62 built-in tools across 5 plugins; any MCP client is offered 42 of them, and the 20 FACO tools work only inside FAC Chat. Per-tool role visibility is controlled centrally via the `FAC Tool Configuration` DocType and AST-based category detection (read-only / write / read-write / privileged) — there is no fixed "X tools per role" mapping.

- **System Manager**: All tools, including privileged ones like `run_python_code` and `run_database_query`
- **Assistant Admin**: Read/write tools across all enabled plugins; privileged tools by configuration
- **Assistant User**: Read-only and standard write tools by default; configurable per tool

**2. DocType Access Matrix**

```python
RESTRICTED_DOCTYPES = {
    "Assistant User": [
        # 30+ system administration DocTypes
        "System Settings", "Role", "User Permission", "Custom Script",
        "Server Script", "DocType", "Custom Field", etc.
    ]
}
```

**3. Sensitive Field Protection**

```python
SENSITIVE_FIELDS = {
    "all_doctypes": ["password", "api_key", "secret_key", "private_key", ...],
    "User": ["password", "api_key", "login_attempts", "last_login", ...],
    "Email Account": ["password", "smtp_password", "access_token", ...]
    # 50+ sensitive fields across 15+ DocTypes
}
```

### 2. Permission Validation System

#### **Document Access Validation Flow**

```python
def validate_document_access(user, doctype, name, perm_type="read"):
    # 1. Check role-based DocType accessibility
    if not is_doctype_accessible(doctype, user_role):
        return access_denied

    # 2. Frappe DocType-level permissions
    if not frappe.has_permission(doctype, perm_type, user=user):
        return permission_denied

    # 3. Document-specific permissions (row-level security)
    if name and not frappe.has_permission(doctype, perm_type, doc=name, user=user):
        return document_access_denied

    # 4. Submitted document state validation
    if perm_type in ["write", "delete"] and doc.docstatus == 1:
        return submitted_document_protection
```

For `create` there is no document yet, so step 3 has nothing to check. Frappe checks the new document itself when `create_document` calls `insert()`, through `has_permission` hooks that a DocType can customize. A refusal is a message-less `frappe.PermissionError`, because Frappe keeps the reason in `frappe.flags.error_message`. The `exception_message()` helper in `core/base_tool.py` recovers it (with markup stripped and whitespace collapsed), so the tool result carries the reason instead of an empty error. See [Permissions and error messages](../api/tool-reference#permissions-and-error-messages).

#### **Row-Level Security Implementation**

- **Company-Based Filtering**: Automatic enforcement through Frappe's permission system
- **User-Scoped Data**: Users can only access their own audit logs and connection logs
- **Permission Query Conditions**: Custom query filters for enhanced security
- **Dynamic Filtering**: Contextual data access based on user roles and permissions

### 3. Input Validation & Data Protection

#### **JSON Schema Validation**

- **Tool Arguments**: All tool inputs validated against JSON schemas
- **Type Checking**: Automatic type validation and conversion
- **Sanitization**: Input sanitization for security
- **Error Handling**: Secure error messages without data leakage

#### **Sensitive Data Filtering**

```python
def filter_sensitive_fields(doc_dict, doctype, user_role):
    if user_role == "System Manager":
        return doc_dict  # Full access for System Managers

    # Replace sensitive values with "***RESTRICTED***"
    for field in get_sensitive_fields(doctype):
        if field in doc_dict:
            doc_dict[field] = "***RESTRICTED***"
```

#### **Query Field Checks**

A field the user cannot read must not narrow a query either, or its value can be worked out from
which records match. Before `list_documents` runs a query, `check_query_fields`
(`frappe_assistant_core/core/field_access.py`) refuses any field named in `filters`, in
`order_by`, or inside an expression or alias in `fields`, when that field is:

- above the user's permission level for the DocType (Frappe v16 refuses this itself; v15 does not), or
- withheld for the user's role by `SENSITIVE_FIELDS`, or by a DocType's own `ADMIN_ONLY_FIELDS` entry
  for an Assistant User.

Standard columns such as `creation`, `owner` and `docstatus` stay queryable. `get_doctype_info`
leaves the same fields out of its field lists.

### 4. SQL Security & Query Protection

#### **Query Security Controls**

- **Query Restrictions**: Only SELECT statements allowed in query tools
- **Parameterization**: All queries use parameterized statements
- **Permission Checks**: Database access requires appropriate permissions
- **Timeout Protection**: Query timeouts prevent resource exhaustion
- **Result Filtering**: Query results filtered through permission system

#### **Safe Execution Environment**

- **Sandboxed Python**: Safe code execution with restricted imports
- **Context Isolation**: User context preserved throughout execution
- **Resource Limits**: Memory and execution time limits
- **Error Isolation**: Tool errors don't affect core system

### 5. Comprehensive Audit Trail

#### **Security Event Logging**

```python
def audit_log_tool_access(user, tool_name, arguments, result):
    audit_log = {
        "user": user,
        "tool_name": tool_name,
        "arguments": frappe.as_json(arguments),
        "success": result.get("success", False),
        "error": result.get("error", ""),
        "ip_address": frappe.local.request_ip,
        "timestamp": frappe.utils.now()
    }
```

#### **Audit Features**

- **Complete Tool Logging**: Every tool execution logged with full context
- **Success/Failure Tracking**: Both successful and failed operations recorded
- **IP Address Tracking**: Security monitoring with source IP logging
- **User-Scoped Access**: Users can only view their own audit entries
- **Admin Oversight**: System Managers can view all audit entries

### 6. Administrative Protection

#### **Special Safeguards**

- **Administrator Account Protection**: Hardcoded protection preventing non-admin access
- **Submitted Document Protection**: Prevents modification of submitted documents
- **System Settings Restriction**: Complete access restriction to system configuration
- **Role Management Security**: Permission and role management restricted to admins

#### **Security Best Practices**

- **Defense in Depth**: Multiple security layers with redundant checking
- **Principle of Least Privilege**: Minimal access rights for each role
- **Fail-Safe Defaults**: Restrictive permissions by default
- **Complete Audit Trail**: Full logging for security monitoring and forensics

### 7. Integration with Frappe Security

#### **Native Permission System Integration**

- **frappe.has_permission()**: Deep integration with Frappe's permission engine
- **Permission Query Conditions**: Custom query filters for row-level security
- **User Permissions**: Automatic enforcement of user-specific data restrictions
- **Company-Based Filtering**: Seamless multi-company security support

#### **Built-in Security Features**

- **Session Management**: Leverages Frappe's session handling
- **IP Restriction**: Integration with Frappe's IP-based access control
- **Two-Factor Authentication**: Compatible with Frappe's 2FA system
- **Password Policies**: Honors Frappe's password complexity requirements

### 8. Security Monitoring & Analytics

#### **Real-time Security Monitoring**

- **Permission Denial Tracking**: Monitor failed access attempts
- **Tool Usage Patterns**: Analyze tool usage across different roles
- **Sensitive Data Access**: Monitor access to sensitive DocTypes and fields
- **Security Incident Detection**: Automated detection of suspicious activities

#### **Security Metrics**

- **Access Control Effectiveness**: Permission denial rates and patterns
- **User Activity Analysis**: Behavioral analysis for anomaly detection
- **Role Distribution**: Understanding of role-based tool usage
- **Audit Compliance**: Complete audit trails for regulatory requirements

## Performance Considerations

### 1. Caching Strategy

- **Plugin State**: Plugin states persisted in database
- **Tool Registry**: Efficient tool discovery and registration
- **Permission Results**: Cached with TTL through Frappe
- **Configuration**: Hierarchical configuration caching
- **Metadata**: DocType metadata cached through Frappe

### 2. Lazy Loading

- **Plugin Loading**: Plugins loaded only when enabled
- **Tool Instantiation**: Tools created on first use
- **Dependency Import**: Heavy libraries imported on demand

### 3. Resource Management

- **Connection Pooling**: Database connections managed by Frappe
- **Memory Management**: Proper cleanup in tool execution
- **Error Isolation**: Plugin errors don't affect core system

## Extensibility Patterns

### 1. Adding Core Tools

```python
# 1. Create tool class inheriting from BaseTool
class MyTool(BaseTool):
    def __init__(self):
        super().__init__()
        self.name = "my_tool"
        # ... configuration

    def execute(self, arguments):
        # ... implementation

# 2. Place in appropriate plugins/core/tools/ file
# 3. Tool automatically discovered on server start
```

### 2. Creating Plugins

```python
# 1. Create plugin directory structure
plugins/my_plugin/
├── __init__.py
├── plugin.py        # Plugin definition
├── requirements.txt # Dependencies (optional)
└── tools/          # Plugin tools
    ├── __init__.py
    ├── my_tool.py
    └── another_tool.py

# 2. Implement BasePlugin
class MyPlugin(BasePlugin):
    def get_info(self):
        return {
            'name': 'my_plugin',
            'display_name': 'My Plugin',
            'description': 'Custom plugin description',
            'version': '1.0.0',
            'dependencies': ['pandas', 'numpy'],  # Optional
            'requires_restart': False
        }

    def get_tools(self):
        return ['my_tool', 'another_tool']

    def validate_environment(self):
        # Check if dependencies are available
        return True, None  # True if valid, error message if not

# 3. Plugin automatically discovered on server start
```

### 3. Customizing Behavior

- **Hook System**: Plugins can register hooks for events
- **Configuration**: Settings stored in DocTypes
- **Overrides**: Core behavior can be extended via plugins
- **Custom Validators**: Add custom validation logic

## Testing Architecture

### 1. Test Structure

```
tests/
├── test_plugin_system.py    # Plugin system tests
├── test_core_tools.py       # Core tool tests
├── test_api_endpoints.py    # API endpoint tests
└── plugin-specific tests    # Individual plugin tests
```

### 2. Test Patterns

- **Unit Tests**: Individual tool and component testing
- **Integration Tests**: End-to-end MCP protocol testing
- **Plugin Tests**: Plugin loading and tool execution
- **Permission Tests**: Security and access control testing

## Deployment Considerations

### 1. Installation

- **App Installation**: Standard Frappe app installation
- **Dependency Management**: Optional dependencies for plugins
- **Configuration**: DocType-based configuration
- **Migration**: Automatic schema updates

### 2. Scaling

- **Horizontal Scaling**: Stateless design supports multiple instances
- **Database Scaling**: Leverages Frappe's database layer
- **Caching**: Redis integration through Frappe
- **Load Balancing**: No special requirements

### 3. Monitoring

- **Logging**: Comprehensive logging through Frappe
- **Error Tracking**: Integration with Frappe error system
- **Performance**: Tool execution timing and metrics
- **Health Checks**: Plugin validation and status

## Skills Subsystem

Skills are markdown knowledge documents stored in the **FAC Skill** DocType and surfaced to MCP clients as Resources. A Tool Usage skill teaches the LLM how to use one tool well; a Workflow skill describes a multi-step procedure. Either way, the markdown is fetched on demand — it doesn't inflate every `tools/list` response — and can be shipped with an app via the `assistant_skills` hook or authored by users through the FAC Admin UI.

### Component flow

```mermaid
graph TB
    subgraph "MCP Client"
        Client[Claude Desktop / Web / Inspector]
    end

    subgraph "MCP Server"
        ToolsList[tools/list handler]
        ResList[resources/list handler]
        ResRead[resources/read handler]
    end

    subgraph "Skills Subsystem"
        SM[SkillManager<br/>stateless, per-request]
        PermQuery[Permission query<br/>get_skill_permission_query_conditions]
        ToolMap[get_tool_skill_map<br/>tool → skill lookup]
    end

    subgraph "Storage"
        FACSkill[(FAC Skill DocType<br/>markdown in content field)]
        SkillCache[(Redis cache<br/>key: skills)]
    end

    Client -->|tools/list| ToolsList
    Client -->|resources/list| ResList
    Client -->|resources/read uri=fac://skills/...| ResRead

    ToolsList -->|skill_mode=replace| ToolMap
    ResList --> SM
    ResRead --> SM

    SM --> PermQuery
    SM --> FACSkill
    ToolMap --> FACSkill
    FACSkill -.cache invalidation on write.-> SkillCache
```

### Installation paths

1. **App-bundled skills** — a Frappe app declares `assistant_skills` in its `hooks.py`, pointing to a manifest JSON + markdown content directory. `bench migrate` upserts every entry, marking rows with `is_system=1, source_app=<app>`. Obsolete entries are removed on re-migrate; all of the app's skills are removed when the app is uninstalled.
2. **User-authored skills** — a user creates rows directly in the FAC Skill DocType via the FAC Admin UI. These have `is_system=0` and an `owner_user` that defaults to the creating user.

Both paths converge on the same storage, permissions model, and MCP surface.

### Skill-mode interaction with the tool list

`Assistant Core Settings.skill_mode` controls how skills interact with `tools/list`:

- **`supplementary`** (default) — tool descriptions are unchanged; skills appear only as separate MCP resources.
- **`replace`** — for every tool that has a linked Published Tool Usage skill, the tool description in `tools/list` is replaced with a short pointer: `<tool_name>: <skill description>. Detailed guidance: fac://skills/<skill-id>`. The full guidance is fetched on demand via `resources/read`. This is a token-optimization path for deployments with many tools.

### Caching and invalidation

Skill queries go through a Redis cache keyed `"skills"` (site-scoped). The cache is invalidated automatically on `FAC Skill.on_update`, `on_trash`, and when the admin toggles a skill's status. This keeps cross-worker Gunicorn deployments consistent without manual intervention.

### Related documentation

- [Skills Developer Guide](../development/SKILLS_DEVELOPER_GUIDE.md) — shipping skills with your Frappe app
- [Skills User Guide](../guides/SKILLS_USER_GUIDE.md) — creating and publishing skills through the FAC Admin UI
- [Technical Documentation — Skills](TECHNICAL_DOCUMENTATION.md#skills) — SkillManager, caching, and MCP bindings

---

## Future Architecture Considerations

### 1. Enhanced Plugin System

- **Plugin Dependencies**: Inter-plugin dependency management
- **Plugin API Versioning**: Backward compatibility management
- **Plugin Marketplace**: Central plugin repository
- **Hot Reloading**: Runtime plugin updates

### 2. Advanced Features

- **Streaming Responses**: Large result set streaming
- **Async Operations**: Long-running operation support
- **Batch Processing**: Enhanced bulk operation support
- **Real-time Features**: WebSocket-based real-time updates

### 3. Integration Enhancements

- **External APIs**: Third-party service integration
- **Webhook Support**: Event-driven integrations
- **Advanced Security**: OAuth, JWT, and advanced auth
- **Multi-tenancy**: Enhanced multi-site support

This architecture provides a solid foundation for extensible, maintainable, and scalable AI assistant integration with Frappe systems.
