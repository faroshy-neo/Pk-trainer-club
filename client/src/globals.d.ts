declare module "*.css";
declare module "*.jpg";
declare module "*.png";
declare module "*.json" {
  const value: unknown;
  export default value;
}
