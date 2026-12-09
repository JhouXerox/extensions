import { DocumentNode, Kind, parseType, visit } from "graphql";

const unsupportedFields = new Set(["closedAt", "resolvedDiscussionsCount", "resolvableDiscussionsCount"]);
const unsupportedArguments = new Set(["search", "in", "assigneeUsernames", "includeArchived"]);
const legacyLabelsType = parseType("[String!]");

const archivedField = { kind: Kind.FIELD, name: { kind: Kind.NAME, value: "archived" } } as const;
const usernameField = { kind: Kind.FIELD, name: { kind: Kind.NAME, value: "username" } } as const;

export function gitLab14MergeRequestQuery(query: DocumentNode, group = false): DocumentNode {
  const omitted = group ? new Set([...unsupportedArguments, "reviewerUsername"]) : unsupportedArguments;
  return visit(query, {
    VariableDefinition(node) {
      const name = node.variable.name.value;
      if (omitted.has(name)) {
        return null;
      }
      if (name === "labelName") {
        return { ...node, type: legacyLabelsType };
      }
    },
    Argument(node) {
      if (omitted.has(node.name.value)) {
        return null;
      }
      if (node.name.value === "labelName") {
        return { ...node, name: { ...node.name, value: "labels" } };
      }
    },
    Field(node) {
      if (unsupportedFields.has(node.name.value)) {
        return null;
      }
      const selectionSet = node.selectionSet;
      if (!selectionSet) {
        return;
      }
      if (node.name.value === "detailedStatus") {
        return {
          ...node,
          selectionSet: {
            ...selectionSet,
            selections: selectionSet.selections.filter(
              (selection) => selection.kind !== Kind.FIELD || selection.name.value !== "name",
            ),
          },
        };
      }
      if (node.name.value === "project" && !node.arguments?.length) {
        return { ...node, selectionSet: { ...selectionSet, selections: [...selectionSet.selections, archivedField] } };
      }
      if (group && node.name.value === "reviewers") {
        return visit(node, {
          Field(field) {
            if (field.name.value === "nodes" && field.selectionSet) {
              return {
                ...field,
                selectionSet: {
                  ...field.selectionSet,
                  selections: [...field.selectionSet.selections, usernameField],
                },
              };
            }
          },
        });
      }
    },
  });
}
