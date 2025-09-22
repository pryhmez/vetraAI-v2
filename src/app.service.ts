import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHello(): string {
    return 'Welcome to Vetra AI - Interactive Job Recommendation System';
  }
}
