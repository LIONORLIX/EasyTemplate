// 生成模版：单个/批量应用模版生成设计稿

import { loadTemplates } from './storage';

function getTextNodesInOrder(root: SceneNode): TextNode[] {
  const result: TextNode[] = [];
  function traverse(node: SceneNode): void {
    if (node.type === 'TEXT') {
      result.push(node);
    }
    if ('children' in node) {
      for (const child of node.children) {
        traverse(child);
      }
    }
  }
  traverse(root);
  return result;
}

function getInstanceNodesInOrder(root: SceneNode): InstanceNode[] {
  const result: InstanceNode[] = [];
  function traverse(node: SceneNode): void {
    if (node.type === 'INSTANCE') {
      result.push(node);
    }
    if ('children' in node) {
      for (const child of node.children) {
        traverse(child);
      }
    }
  }
  traverse(root);
  return result;
}

export async function applyTemplateSingle(
  templateId: string,
  fields: Record<string, string>,
  instances: Record<string, string>
): Promise<void> {
  const data = loadTemplates();
  const template = data.templates.find((t) => t.id === templateId);

  if (!template) {
    figma.notify('模版不存在');
    return;
  }

  const sourceNode = (await figma.getNodeByIdAsync(template.sourceNodeId)) as SceneNode | null;

  if (!sourceNode) {
    figma.notify('源节点不存在，模版可能已失效');
    return;
  }

  const clonedNode = sourceNode.clone();
  const cloneTextNodes = getTextNodesInOrder(clonedNode);
  const cloneInstanceNodes = getInstanceNodesInOrder(clonedNode);

  for (let i = 0; i < template.textMappings.length; i++) {
    const mapping = template.textMappings[i];
    const fieldValue = fields[mapping.fieldName];
    if (fieldValue !== undefined && i < cloneTextNodes.length) {
      const node = cloneTextNodes[i];
      try {
        const fontNames = node.getRangeAllFontNames(0, node.characters.length);
        for (const font of fontNames) {
          await figma.loadFontAsync(font);
        }
        node.characters = fieldValue;
      } catch {
        try {
          await figma.loadFontAsync(node.fontName as FontName);
          node.characters = fieldValue;
        } catch {
          try {
            node.characters = fieldValue;
          } catch {
            // 忽略错误
          }
        }
      }
    }
  }

  for (let i = 0; i < template.instanceMappings.length; i++) {
    const mapping = template.instanceMappings[i];
    const instanceId = instances[mapping.fieldName];
    if (instanceId && i < cloneInstanceNodes.length) {
      const node = cloneInstanceNodes[i];
      const targetInstance = (await figma.getNodeByIdAsync(instanceId)) as InstanceNode | null;
      if (targetInstance && targetInstance.type === 'INSTANCE') {
        try {
          node.mainComponent = targetInstance.mainComponent;
        } catch {
          // 忽略错误
        }
      }
    }
  }

  if ('x' in clonedNode && 'y' in clonedNode) {
    clonedNode.x = sourceNode.x + (sourceNode.width || 0) + 50;
    clonedNode.y = sourceNode.y;
  }

  figma.currentPage.appendChild(clonedNode);
  figma.currentPage.selection = [clonedNode];
  figma.viewport.scrollAndZoomIntoView([clonedNode]);

  figma.notify('模版应用成功！');
}

export async function applyTemplateBatch(
  templateId: string,
  dataArray: Record<string, string>[]
): Promise<void> {
  const data = loadTemplates();
  const template = data.templates.find((t) => t.id === templateId);

  if (!template) {
    figma.notify('模版不存在');
    return;
  }

  const sourceNode = (await figma.getNodeByIdAsync(template.sourceNodeId)) as SceneNode | null;

  if (!sourceNode) {
    figma.notify('源节点不存在，模版可能已失效');
    return;
  }

  const clonedNodes: SceneNode[] = [];
  const nodeWidth = 'width' in sourceNode ? sourceNode.width : 300;
  const nodeHeight = 'height' in sourceNode ? sourceNode.height : 200;
  const spacing = 50;
  const itemsPerRow = Math.floor((figma.viewport.bounds.width * 2) / (nodeWidth + spacing));

  for (let i = 0; i < dataArray.length; i++) {
    const rowData = dataArray[i];
    const clonedNode = sourceNode.clone();
    const cloneTextNodes = getTextNodesInOrder(clonedNode);
    const cloneInstanceNodes = getInstanceNodesInOrder(clonedNode);

    for (let j = 0; j < template.textMappings.length; j++) {
      const mapping = template.textMappings[j];
      const fieldValue = rowData[mapping.fieldName];
      if (fieldValue !== undefined && j < cloneTextNodes.length) {
        const node = cloneTextNodes[j];
        try {
          const fontNames = node.getRangeAllFontNames(0, node.characters.length);
          for (const font of fontNames) {
            await figma.loadFontAsync(font);
          }
          node.characters = fieldValue;
        } catch {
          try {
            await figma.loadFontAsync(node.fontName as FontName);
            node.characters = fieldValue;
          } catch {
            try {
              node.characters = fieldValue;
            } catch {
              // 忽略错误
            }
          }
        }
      }
    }

    for (let j = 0; j < template.instanceMappings.length; j++) {
      const mapping = template.instanceMappings[j];
      const instanceId = rowData[mapping.fieldName];
      if (instanceId && j < cloneInstanceNodes.length) {
        const node = cloneInstanceNodes[j];
        const targetInstance = (await figma.getNodeByIdAsync(instanceId)) as InstanceNode | null;
        if (targetInstance && targetInstance.type === 'INSTANCE') {
          try {
            node.mainComponent = targetInstance.mainComponent;
          } catch {
            // 忽略错误
          }
        }
      }
    }

    const row = Math.floor(i / itemsPerRow);
    const col = i % itemsPerRow;

    if ('x' in clonedNode && 'y' in clonedNode) {
      clonedNode.x = sourceNode.x + col * (nodeWidth + spacing);
      clonedNode.y = sourceNode.y + row * (nodeHeight + spacing);
    }

    figma.currentPage.appendChild(clonedNode);
    clonedNodes.push(clonedNode);
  }

  if (clonedNodes.length > 0) {
    figma.currentPage.selection = clonedNodes;
    figma.viewport.scrollAndZoomIntoView(clonedNodes);
  }

  figma.notify(`成功生成 ${dataArray.length} 个设计稿！`);
}
