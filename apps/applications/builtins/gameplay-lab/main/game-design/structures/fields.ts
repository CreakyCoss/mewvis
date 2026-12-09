export interface IntegerField<Key extends string = string> {
  key: Key;
  label: string;
  accessibleName: string;
  min: number;
  max: number;
}
