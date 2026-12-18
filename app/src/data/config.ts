// Addresses of our AWS, written by cloud/deploy.ps1. Addresses only, no secrets: the login protects the data.
// The file is missing until AWS is set up; then only the demo works.

export interface AwsConfig {
  api: string;
  region: string;
  clientId: string;
  login?: string; // only for tests on our own computer
}

const found = import.meta.glob<AwsConfig>("./aws-config.json", { eager: true, import: "default" });
export const config: AwsConfig | undefined = Object.values(found)[0];
