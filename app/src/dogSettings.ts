export interface DogSettings {
 x:number|null;y:number|null;scale:number;alwaysOnTop:boolean;clickThroughLocked:boolean;
 autostart:boolean;listeningPaused:boolean;
 occasionalJump:boolean;occasionalKiss:boolean;jumpIntervalMinutes:number;kissIntervalMinutes:number;
 jumpRepeats:number;kissRepeats:number;jumpExpression:string;kissExpression:string;
 shortcutSlots:Array<{keys:number[];expression:string}>;
 [key:string]:unknown;
}

