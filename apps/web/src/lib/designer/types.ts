export type CardSide = "front" | "back";

export type ElementType = "shape" | "text" | "image" | "icon" | "graphic";

export type ShapeKind = "rect" | "circle" | "line" | "path";

export type IconKind =
  | "id-card"
  | "user"
  | "blood"
  | "calendar"
  | "phone"
  | "building"
  | "briefcase"
  | "map-pin"
  | "clipboard"
  | "users";

export type GraphicKind =
  | "crane-car"
  | "factory"
  | "hazard-stripes"
  | "qr-code"
  | "company-seal";

export type ImageRole = "logo" | "photo" | "watermark" | "seal" | "custom";

export interface CardElement {
  id: string;
  name: string;
  side: CardSide;
  type: ElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  visible: boolean;
  locked?: boolean;
  opacity?: number;

  // Common styling
  fill?: string;
  backgroundColor?: string;
  stroke?: string;
  strokeWidth?: number;

  // Shape properties
  shapeKind?: ShapeKind;
  rx?: number;
  pathData?: string;
  gradientTo?: string;

  // Text properties
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string | number;
  textAlign?: "left" | "center" | "right";
  letterSpacing?: number;
  lineHeight?: number;

  // Image properties
  src?: string;
  imageRole?: ImageRole;
  clipCircle?: boolean;
  borderColor?: string;
  borderWidth?: number;
  imageScale?: number;
  imageOffsetX?: number;
  imageOffsetY?: number;

  // Icon & Graphic properties
  iconKind?: IconKind;
  graphicKind?: GraphicKind;
  accentColor?: string;
  qrValue?: string;
  sealTitle?: string;
  sealSubtitle?: string;
  sealGstin?: string;
  sealAddressLine1?: string;
  sealAddressLine2?: string;
  sealAddressLine3?: string;
}

export interface CardProject {
  version: "1.0";
  cardWidthMm: 54;
  cardHeightMm: 85.6;
  viewBoxWidth: 540;
  viewBoxHeight: 856;
  frontElements: CardElement[];
  backElements: CardElement[];
  metadata: {
    driverId?: string;
    driverName?: string;
    updatedAt: string;
  };
}

export interface DriverTemplateSeed {
  id?: string;
  fullName?: string;
  employeeNumber?: string;
  driverNumber?: string;
  bloodGroup?: string;
  dob?: string;
  mobileNumber?: string;
  vendorName?: string;
  category?: string;
  siteName?: string;
  workLocation?: string;
  vendorContactName?: string;
  vendorContactPhone?: string;
  photoDataUrl?: string | null;
  verificationUrl?: string | null;
}
