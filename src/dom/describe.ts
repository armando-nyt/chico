/** Names a node in an error message, such as `<tbody>`. */
export function describe(node: Node): string {
  if (node instanceof Element) {
    return `<${node.localName}${node.id ? ` id="${node.id}"` : ""}>`;
  }
  if (node instanceof Text) return `text ${JSON.stringify(node.data.slice(0, 40))}`;
  return node.nodeName;
}
