export type ApplicationCapability = {
  name: string;
  label: string;
  description: string;
  audience: ("host-chat" | "application")[];
};
