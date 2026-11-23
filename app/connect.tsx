import { Gate } from "../src/gate";
import { HomeIconPicker } from "../src/home-icon";
import { Conversation } from "../src/conversation";
import { MealPicker } from "../src/meal-picker";

export default function Connect() {
  return (
    <Gate
      footer={<HomeIconPicker />}
      offline={
        <>
          <MealPicker />
          <Conversation />
        </>
      }
    />
  );
}
