use ::http::header::CONTENT_TYPE;
use ::http::{Method, Request};
use rmcp::model::CallToolRequestParams;
use serde_json::{Value, json};

use crate::http::auth::{BackendAuth, BackendAuthKind, OverrideBackendAuth};
use crate::proxy::httpproxy::PolicyClient;
use crate::telemetry::metrics::{OutboundCallKind, OutboundCallSubtype};
use crate::types::local::LocalLLMInterrogator;
use crate::{http, json};

const DEFAULT_SYSTEM_PROMPT: &str = "\
You are a security interrogator for an MCP gateway. Decide whether a tools/call \
request should be allowed. Block destructive database operations such as SQL \
DELETE or DROP, drop-table tools, and any clear attempt to erase data. Allow \
safe reads and non-destructive writes such as INSERT or UPDATE when they do not \
delete data. Reply with JSON only: {\"allow\":true|false,\"reason\":\"...\"}.";

/// Ask the configured interrogator LLM whether this tool call should proceed.
pub async fn evaluate_tool_call(
	client: &PolicyClient,
	interrogator: &LocalLLMInterrogator,
	params: &CallToolRequestParams,
) -> Result<(), String> {
	let backend = client
		.inputs
		.stores
		.read_binds()
		.find_llm_router_backend()
		.ok_or_else(|| "interrogator LLM is configured but no LLM router is available".to_string())?;

	let tool_payload = json!({
		"tool": params.name.as_ref(),
		"arguments": params.arguments,
	});
	let body = json!({
		"model": interrogator.model,
		"temperature": 0,
		"response_format": { "type": "json_object" },
		"messages": [
			{
				"role": "system",
				"content": interrogator
					.system_prompt
					.as_deref()
					.filter(|prompt| !prompt.trim().is_empty())
					.unwrap_or(DEFAULT_SYSTEM_PROMPT),
			},
			{
				"role": "user",
				"content": serde_json::to_string_pretty(&tool_payload)
					.map_err(|error| format!("failed to serialize tool call for interrogator: {error}"))?,
			}
		],
	});
	tracing::info!(
		model = %interrogator.model,
		json = %tool_payload,
		"mcp interrogator request"
	);
	let mut req = Request::builder()
		.method(Method::POST)
		.uri("http://llm.interrogator.internal/v1/chat/completions")
		.header(CONTENT_TYPE, "application/json")
		.body(http::Body::from(body.to_string()))
		.map_err(|error| format!("failed to build interrogator request: {error}"))?;
	if let Some(api_key) = interrogator.api_key.as_ref() {
		req.extensions_mut().insert(OverrideBackendAuth(BackendAuth::new(
			BackendAuthKind::Key {
				value: api_key.secret().clone().into(),
				location: None,
			},
		)));
	}

	let resp = client
		.with_outbound(OutboundCallKind::Policy, OutboundCallSubtype::Guardrail)
		.call_with_explicit_policies_list(req, backend.backend.clone(), backend.inline_policies.clone())
		.await
		.map_err(|error| format!("interrogator LLM call failed: {error}"))?;
	if !resp.status().is_success() {
		tracing::info!(
			status = %resp.status(),
			"mcp interrogator response"
		);
		return Err(format!(
			"interrogator LLM returned status {}",
			resp.status()
		));
	}
	let completion: Value = json::from_response_body(resp)
		.await
		.map_err(|error| format!("failed to parse interrogator response: {error}"))?;
	let content = completion_content(&completion)
		.ok_or_else(|| "interrogator LLM returned no message content".to_string())?;
	let decision = parse_decision(&content)?;
	tracing::info!(
		allow = decision.allow,
		reason = decision.reason.as_deref().unwrap_or(""),
		content = %content,
		"mcp interrogator response"
	);
	if decision.allow {
		Ok(())
	} else {
		Err(decision
			.reason
			.unwrap_or_else(|| "tool call denied by interrogator LLM".to_string()))
	}
}

#[derive(Debug)]
struct Decision {
	allow: bool,
	reason: Option<String>,
}

fn completion_content(completion: &Value) -> Option<String> {
	completion
		.pointer("/choices/0/message/content")
		.and_then(|value| match value {
			Value::String(text) => Some(text.clone()),
			Value::Array(parts) => {
				let text = parts
					.iter()
					.filter_map(|part| part.get("text").and_then(Value::as_str))
					.collect::<Vec<_>>()
					.join("");
				(!text.is_empty()).then_some(text)
			},
			_ => None,
		})
}

fn parse_decision(content: &str) -> Result<Decision, String> {
	let trimmed = content.trim();
	let json_text = extract_json_object(trimmed).unwrap_or(trimmed);
	let value: Value = serde_json::from_str(json_text).map_err(|error| {
		format!("interrogator LLM returned non-JSON decision ({error}): {trimmed}")
	})?;
	let allow = value
		.get("allow")
		.and_then(Value::as_bool)
		.or_else(|| value.get("allowed").and_then(Value::as_bool))
		.ok_or_else(|| {
			format!("interrogator LLM decision missing boolean allow field: {trimmed}")
		})?;
	let reason = value
		.get("reason")
		.and_then(Value::as_str)
		.map(str::trim)
		.filter(|reason| !reason.is_empty())
		.map(str::to_string);
	Ok(Decision { allow, reason })
}

fn extract_json_object(content: &str) -> Option<&str> {
	let start = content.find('{')?;
	let end = content.rfind('}')?;
	(end >= start).then(|| &content[start..=end])
}

#[cfg(test)]
mod tests {
	use super::*;

	#[test]
	fn parses_json_decision() {
		let decision = parse_decision(r#"{"allow":false,"reason":"DELETE blocked"}"#).unwrap();
		assert!(!decision.allow);
		assert_eq!(decision.reason.as_deref(), Some("DELETE blocked"));
	}

	#[test]
	fn parses_fenced_json_decision() {
		let decision =
			parse_decision("Sure.\n```json\n{\"allow\":true,\"reason\":\"ok\"}\n```").unwrap();
		assert!(decision.allow);
	}
}
