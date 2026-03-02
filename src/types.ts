// 模版相关数据结构与消息类型

export interface TextMapping {
  nodeId: string;
  fieldName: string;
  originalText: string;
}

export interface InstanceMapping {
  nodeId: string;
  fieldName: string;
  componentId?: string;
}

export interface Template {
  id: string;
  name: string;
  sourceNodeId: string;
  textMappings: TextMapping[];
  instanceMappings: InstanceMapping[];
  createdAt: number;
}

export interface TemplateData {
  templates: Template[];
}

export type Message =
  | { type: 'create-template'; name: string }
  | { type: 'get-templates' }
  | { type: 'delete-template'; templateId: string }
  | { type: 'apply-template-single'; templateId: string; fields: Record<string, string>; instances: Record<string, string> }
  | { type: 'apply-template-batch'; templateId: string; data: Record<string, string>[] }
  | { type: 'get-selection-info' }
  | { type: 'cancel' };
