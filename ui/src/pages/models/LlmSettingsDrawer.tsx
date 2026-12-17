import { Input, Switch } from 'antd';
import { Bot, Server, ShieldCheck } from 'lucide-react';
import { useId, useState } from 'react';

import { ConfigDiffSaveActions } from '@/components/ConfigDiffDrawer';
import { useChangedFields } from '@/components/EditorContracts';
import { FreeformCombobox } from '@/components/FreeformCombobox';
import { GatewayBindingEditor, type GatewayBindingValue } from '@/components/GatewayBindingEditor';
import { Drawer, Field } from '@/components/Primitives';
import { ensureLlm, llmSettingsFields } from '@/config';
import {
	SecretField,
	secretFrom,
	secretToValue,
	type SecretDraft
} from '@/policies/backendAuth/common';
import { AdvancedSettingPanel, AdvancedSettingRow, PolicySection } from '@/policies/PolicyLayout';
import type { SchemaHelp } from '@/schemaHelp';
import type { GatewayConfig, LlmConfig } from '@/types';

export type LlmSettingsPatch = Partial<Omit<LlmConfig, 'gateways' | 'port'>> & {
	gateways?: LlmConfig['gateways'] | null;
	port?: number | null;
};

type InterrogatorSettings = NonNullable<LlmConfig['interrogator']>;

export function LlmSettingsDrawer(props: {
	config?: GatewayConfig | null;
	llm?: LlmConfig | null;
	modelNames?: string[];
	databaseBacked?: boolean;
	readOnlyFields?: ReadonlySet<string>;
	help: SchemaHelp;
	saving: boolean;
	saveError?: string | null;
	onClose: () => void;
	onSave: (settings: LlmSettingsPatch) => void;
}) {
	const formId = useId();
	const interrogatorId = useId();
	const [binding, setBinding] = useState<GatewayBindingValue>({
		gateways: props.llm?.gateways ?? null,
		port: props.llm?.port ?? null
	});
	const [interrogatorEnabled, setInterrogatorEnabled] = useState(
		Boolean(props.llm?.interrogator?.enabled ?? props.llm?.interrogator)
	);
	const [interrogatorModel, setInterrogatorModel] = useState(props.llm?.interrogator?.model ?? '');
	const [interrogatorApiKey, setInterrogatorApiKey] = useState<SecretDraft>(() =>
		secretFrom(props.llm?.interrogator?.apiKey, 'default')
	);
	const [interrogatorPrompt, setInterrogatorPrompt] = useState(
		props.llm?.interrogator?.systemPrompt ?? ''
	);
	const usesGateway = binding.gateways != null && binding.gateways.length > 0;
	const apiKey = secretToValue(interrogatorApiKey);
	const interrogator: InterrogatorSettings | null =
		interrogatorEnabled && interrogatorModel.trim()
			? {
					model: interrogatorModel.trim(),
					enabled: true,
					...(apiKey != null ? { apiKey } : {}),
					...(interrogatorPrompt.trim() ? { systemPrompt: interrogatorPrompt.trim() } : {})
				}
			: null;
	const patch: LlmSettingsPatch = {
		gateways: binding.gateways ?? [],
		port: usesGateway ? null : binding.port,
		interrogator
	};
	// The settings are replaced as a whole: carry tls through (it can't sit beside gateways) and
	// leave out file-owned fields. Fields the form was not used to change keep their configured value.
	const original = settingsResource(props.llm ?? {}, props.readOnlyFields);
	const settings = useChangedFields(
		original,
		settingsResource({ ...patch, tls: usesGateway ? null : props.llm?.tls }, props.readOnlyFields)
	);
	const bindingReadOnly = Boolean(
		props.readOnlyFields?.has('gateways') || props.readOnlyFields?.has('port')
	);
	const interrogatorReadOnly = Boolean(props.readOnlyFields?.has('interrogator'));
	const modelOptions = [
		...new Set([...(props.modelNames ?? []), ...(interrogatorModel ? [interrogatorModel] : [])])
	].sort((a, b) => a.localeCompare(b));

	return (
		<Drawer
			title="Settings"
			onClose={props.onClose}
			error={props.saveError}
			footer={requestClose => (
				<ConfigDiffSaveActions
					config={props.config}
					diffTitle="LLM settings config diff"
					saveLabel="Save settings"
					form={formId}
					saving={props.saving}
					saveDisabled={props.databaseBacked && bindingReadOnly && interrogatorReadOnly}
					onCancel={requestClose}
					onSave={() => props.onSave(settings)}
					resourceDiff={props.databaseBacked ? { original, modified: settings } : undefined}
					applyDiff={next => applyLlmSettings(next, settings, props.readOnlyFields)}
				/>
			)}
		>
			<form
				className="policy-editor-stack"
				id={formId}
				// The footer save button submits this form and runs the save itself.
				onSubmit={event => event.preventDefault()}
			>
				<PolicySection
					icon={<Server size={17} />}
					title="Gateway binding"
					description="Choose how LLM traffic is exposed."
				>
					<div className="form-grid">
						<GatewayBindingEditor
							config={props.config}
							value={binding}
							defaultPort={4000}
							portLabel="Port"
							portPlaceholder="4000"
							portTooltip={props.help.field<LlmConfig>(
								'LocalLLMConfig',
								'port',
								'Gateway port for LLM traffic.'
							)}
							disabled={bindingReadOnly}
							onChange={setBinding}
						/>
					</div>
				</PolicySection>
				<PolicySection
					icon={<ShieldCheck size={17} />}
					title="Interrogator"
					description="Optionally review MCP tools/call requests with an LLM before they reach upstream servers."
				>
					{interrogatorEnabled ? (
						<AdvancedSettingPanel
							icon={<Bot size={17} />}
							title="Review tool calls"
							description="Each tools/call is checked by this model before forwarding. Use a dedicated API key to call a model in another account."
							action={
								<Switch
									checked={interrogatorEnabled}
									disabled={interrogatorReadOnly}
									aria-label="Enable interrogator"
									onChange={setInterrogatorEnabled}
								/>
							}
						>
							<div className="form-grid">
								<Field
									label="Model"
									tooltip={props.help.field(
										'LocalLLMInterrogator',
										'model',
										'Model from llm.models or llm.virtualModels used to approve or deny tool calls.'
									)}
								>
									<FreeformCombobox
										id={`${interrogatorId}-model`}
										ariaLabel="Interrogator model"
										value={interrogatorModel}
										options={modelOptions}
										onChange={setInterrogatorModel}
										placeholder="Select or type a model name"
										emptyText="No configured models yet. Custom model names are allowed."
									/>
								</Field>
								<SecretField
									label="API key"
									tooltip={props.help.field(
										'LocalLLMInterrogator',
										'apiKey',
										"API key for the interrogator call. Overrides the model's provider credentials so a different account can be used."
									)}
									hint="Leave as default to use the selected model's configured credentials."
									value={interrogatorApiKey}
									onChange={setInterrogatorApiKey}
									placeholder="sk-..."
									filePlaceholder="/etc/agentgateway/interrogator-api-key"
									defaultLabel="Use the model's configured credentials"
								/>
								<Field
									label="System prompt"
									tooltip={props.help.field(
										'LocalLLMInterrogator',
										'systemPrompt',
										'Optional system prompt for the interrogator. A built-in security prompt is used when empty.'
									)}
								>
									<Input.TextArea
										id={`${interrogatorId}-prompt`}
										rows={5}
										disabled={interrogatorReadOnly}
										value={interrogatorPrompt}
										placeholder="Leave blank to use the built-in security prompt"
										onChange={event => setInterrogatorPrompt(event.target.value)}
									/>
								</Field>
							</div>
						</AdvancedSettingPanel>
					) : (
						<AdvancedSettingRow
							icon={<Bot size={17} />}
							title="Review tool calls"
							description="Off: tools/call requests go straight to upstream MCP servers."
							action={
								<Switch
									checked={interrogatorEnabled}
									disabled={interrogatorReadOnly}
									aria-label="Enable interrogator"
									onChange={setInterrogatorEnabled}
								/>
							}
						/>
					)}
				</PolicySection>
			</form>
		</Drawer>
	);
}

/** Replaces the LLM settings in `config`, leaving file-owned fields as they are. */
export function applyLlmSettings(
	config: GatewayConfig,
	settings: LlmSettingsPatch,
	readOnlyFields?: ReadonlySet<string>
) {
	const llm = ensureLlm(config) as Record<string, unknown>;
	for (const field of llmSettingsFields) {
		if (readOnlyFields?.has(field)) continue;
		if (!(field in settings) || settings[field] == null) delete llm[field];
		else llm[field] = settings[field];
	}
}

function settingsResource(
	settings: Pick<LlmSettingsPatch, 'gateways' | 'port' | 'tls' | 'interrogator'>,
	readOnlyFields?: ReadonlySet<string>
): LlmSettingsPatch {
	const next: LlmSettingsPatch = {};
	if (!readOnlyFields?.has('gateways')) {
		const gateways = settings.gateways;
		if (gateways != null && !(Array.isArray(gateways) && gateways.length === 0)) {
			next.gateways = gateways;
		}
	}
	if (!readOnlyFields?.has('port') && settings.port != null) next.port = settings.port;
	if (!readOnlyFields?.has('tls') && settings.tls != null) next.tls = settings.tls;
	if (!readOnlyFields?.has('interrogator') && Object.hasOwn(settings, 'interrogator')) {
		// Keep an explicit null so disabling the interrogator clears the stored setting.
		next.interrogator = settings.interrogator ?? null;
	}
	return next;
}
